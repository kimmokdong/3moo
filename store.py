"""Shared atomic project store for the local authoring UI and novel.py."""
import hashlib
import json
import os
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import RLock
from time import monotonic, sleep, time

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT / 'project.json'
BACKUPS = ROOT / '백업'
LOCK = RLock()
MISSING = object()
SECTIONS = {
    '인물':'이름', '연표':'사건', '장소':'지명', '플롯':'범위', '세계관':'항목',
    '지식':'인물', '복선':'단서', '검토':'주제', '근거':'자료', '원고':'화',
}


REQUIRED = {
    '인물': ('이름','출생'), '연표': ('연도','사건','장소','인물'),
    '장소': ('지명',), '플롯': ('범위','계획'), '지식': ('인물',),
    '복선': ('단서',), '세계관': ('항목',), '검토': ('주제',), '근거': ('자료',)
}


def version(data):
    return hashlib.sha256(encode(data)).hexdigest()


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2).encode('utf-8')


def validate(d):
    if not isinstance(d, dict) or d.get('version') != 1 or not d.get('원고'):
        raise ValueError('작품 버전과 원고 목록을 확인하세요.')
    for section in SECTIONS:
        rows = d.get(section)
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise ValueError(section + ' 목록이 손상되었습니다.')
        if any(not isinstance(r.get(k), str) for r in rows for k in REQUIRED.get(section, ())):
            raise ValueError(section + ' 필수 항목 형식을 확인하세요.')
    for n, r in enumerate(d['원고'], 1):
        if r.get('화') != str(n) or not all(isinstance(r.get(k), str) for k in ('상태','본문','장','범위','지시','요약','변화','다음')):
            raise ValueError(f'{n}화 번호와 원고 항목을 확인하세요.')
    for section in ['피드백','수정안']:
        rows = d.get(section, [])
        if not isinstance(rows, list) or not all(isinstance(r, dict) and isinstance(r.get('id'),str) and r['id'] for r in rows):
            raise ValueError(section + ' 식별자를 확인하세요.')
        if len({r['id'] for r in rows}) != len(rows):
            raise ValueError(section + ' 식별자가 중복되었습니다.')
    return d


def read():
    return validate(json.loads(PROJECT.read_text(encoding='utf-8-sig')))


@contextmanager
def locked():
    # The OS releases the lock if either process exits unexpectedly.
    with LOCK, (ROOT / '.studio.lock').open('a+b') as f:
        if f.tell() == 0:
            f.write(b'x')
            f.flush()
        deadline = monotonic() + 8
        while True:
            try:
                f.seek(0)
                if os.name == 'nt':
                    import msvcrt
                    msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except OSError:
                if monotonic() >= deadline:
                    raise OSError('다른 저장이 끝나고 다시 시도해 주세요.')
                sleep(0.04)
        try:
            yield
        finally:
            if os.name == 'nt':
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(f.fileno(), fcntl.LOCK_UN)


def atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.parent.resolve() not in (ROOT, ROOT / '백업'):
        raise ValueError('허용되지 않은 저장 위치입니다.')
    tmp = None
    try:
        with NamedTemporaryFile(dir=path.parent, prefix='.studio-', suffix='.tmp', delete=False) as handle:
            tmp = Path(handle.name)
            handle.write(encode(data))
            handle.flush()
            os.fsync(handle.fileno())
        if json.loads(tmp.read_text(encoding='utf-8')) != data:
            raise ValueError('저장본 검증에 실패했습니다.')
        for attempt in range(6):
            try:
                os.replace(tmp, path)
                break
            except PermissionError:
                if attempt == 5:
                    raise
                sleep(.05)
    finally:
        if tmp:
            tmp.unlink(missing_ok=True)


def backups():
    if BACKUPS.resolve() != BACKUPS:
        raise ValueError('백업 폴더를 확인해 주세요.')
    return sorted((p.name for p in BACKUPS.glob('*.json')
                   if p.is_file() and not p.is_symlink()), reverse=True)


def snapshot(data, reason):
    filename = datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '-' + reason + '.json'
    atomic(BACKUPS / filename, data)


class Conflict(ValueError):
    def __init__(self, latest, fields):
        self.data = latest
        self.conflicts = fields
        super().__init__('다른 작업에서 같은 항목을 바꿨습니다. 두 버전을 비교하세요.')


def _merge(base, want, now, path, conflicts):
    """Combine independent edits. Never guess between concurrent changes to one field."""
    if base == want or now == want:
        return now
    if base == now:
        return want
    if base is MISSING and len(path) == 1 and path[0] in ('피드백','수정안'):
        base = []
    items = (base, want, now)
    if all(isinstance(v, dict) for v in items):
        # A changed request cannot silently inherit a decision made for its older wording.
        if len(path)==2 and path[0] in ('피드백','수정안'):
            conflicts.append(' / '.join(path))
            return now
        # A confirmation must refer to the exact text seen by the author.
        if len(path)==2 and path[0]=='원고' and (
            (want.get('상태')=='확정' and now.get('본문')!=base.get('본문')) or
            (now.get('상태')=='확정' and want.get('본문')!=base.get('본문'))):
            conflicts.append(' / '.join(path + ['확정 원고']))
            return now
        keys = list(now) + [k for k in want if k not in now]
        # Include deleted fields so a concurrent edit vs deletion is detected.
        merged = {}
        for k in keys:
            value = _merge(base.get(k, MISSING), want.get(k, MISSING), now.get(k, MISSING), path+[k], conflicts)
            if value is not MISSING:
                merged[k] = value
        return merged
    if all(isinstance(v, list) for v in items) and len(path) == 1:
        section = path[0]
        for key in ('id', SECTIONS.get(section)):
            if not key or not all(all(isinstance(r, dict) and isinstance(r.get(key), str) and r[key] for r in a)
                                  and len({r[key] for r in a}) == len(a) for a in items):
                continue
            maps = [{r[key]:r for r in a} for a in items]
            # Names in legacy lists may change. Avoid treating two different renames as two rows.
            if key not in ('id','화') and not all(maps[0].keys() <= x.keys() for x in maps[1:]):
                break
            if any([k for k in m if k in maps[0]] != [k for k in maps[0] if k in m] for m in maps[1:]):
                break
            result = []
            for k in list(maps[2]) + [k for k in maps[1] if k not in maps[2]]:
                row = _merge(*(m.get(k, MISSING) for m in maps), path+[k], conflicts)
                if row is not MISSING:
                    result.append(row)
            return result
        # Handle legacy rows without IDs when positions are stable.
        label = SECTIONS.get(section)
        if label and len(base)==len(want)==len(now) and all(
                r.get(label)==s.get(label)==t.get(label) for r,s,t in zip(*items)):
            return [_merge(b,w,n,path+[str(i)],conflicts) for i,(b,w,n) in enumerate(zip(*items),1)]
    conflicts.append(' / '.join(path))
    return now


def save(base, data, backup=False):
    validate(base)
    validate(data)
    with locked():
        latest = read()
        conflicts = []
        merged = _merge(base, data, latest, [], conflicts)
        if conflicts:
            snapshot(data, '충돌-편집본')
            raise Conflict(latest, conflicts)
        validate(merged)
        if latest != merged:
            files = backups()
            if backup or not files or time() - (BACKUPS / files[0]).stat().st_mtime >= 300:
                snapshot(latest, '변경전' if backup else '자동')
            if read() != latest:
                snapshot(data, '충돌-편집본')
                raise Conflict(read(), ['외부 편집'])
            atomic(PROJECT, merged)
        if backup:
            snapshot(merged, '저장본')
        return merged


def restore(name, expected):
    with locked():
        if not isinstance(name, str) or name not in backups():
            raise ValueError('백업 파일을 선택하세요.')
        latest = read()
        if version(latest) != expected:
            raise Conflict(latest, ['복원 전 최신본'])
        data = validate(json.loads((BACKUPS / name).read_text(encoding='utf-8-sig')))
        snapshot(latest, '복원전')
        atomic(PROJECT, data)
        return data
