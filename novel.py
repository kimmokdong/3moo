"""강호군웅록 0.3 · 로컬 집필기와 같은 원본을 사용하는 Codex용 명령."""
from pathlib import Path
from datetime import datetime, timezone
import json,sys,hashlib,uuid
import store

root=Path(__file__).resolve().parent
path=root/'project.json'
basic=('화','본문','요약','변화','다음')
editor=('기대','보상','공개','속사정','화말','첫장면','복선기록')
tables=('세계관','플롯','인물','지식','복선','연표','장소','검토','근거','관계')
if __name__=='__main__' and hasattr(sys.stdout,'reconfigure'):
    sys.stdout.reconfigure(errors='replace')
source=path.read_bytes()
d=json.loads(source.decode('utf-8-sig'))
chap=d['원고']
for r in chap:
    for k in editor:
        r.setdefault(k,'')

def write(p,s):
    p.parent.mkdir(exist_ok=True,parents=True)
    tmp=p.with_name(p.name+'.'+uuid.uuid4().hex+'.new')
    try:
        tmp.write_text(s,encoding='utf8')
        tmp.replace(p)
    finally:
        tmp.unlink(missing_ok=True)
def js(item):
    return json.dumps(item,ensure_ascii=False,indent=2)
def require(test,msg):
    if not test:raise SystemExit(msg)
def row(r):
    return ' / '.join(f'{k}={v}' for k,v in r.items() if v)
def pick(r,fields):
    return {k:r[k] for k in fields}
def get(n):
    require(1<=n<=len(chap),'회차 범위를 확인하세요.')
    return chap[n-1]
def number(n):
    require(str(n).isdigit(),'회차는 숫자로 입력하세요.')
    return int(n)
def stale(r):
    return bool(r['본문'].strip()) and (r.get('재검토')=='필요' or any(not r.get(k,'').strip() for k in basic[2:]))
def check():
    errors=[]
    for i,r in enumerate(chap,1):
        if r['화']!=str(i): errors.append(f'{i}화 번호 불일치')
        if r['상태'] in ['초안','확정','검토'] and not r['본문'].strip():
            errors.append(f'{i}화 본문 누락')
        for k in basic+editor:
            if not isinstance(r.get(k),str):errors.append(f'{i}화 {k} 문자열 필요')
    for k,a in [('인물','이름'),('장소','지명')]:
        v=[x[a] for x in d[k]]
        if len(v)!=len(set(v)) or '' in v:errors.append(k+' 이름 중복 또는 공란')
    names={c['이름']:c['출생'] for c in d['인물']}
    for r in d['연표']:
        if r['장소'] not in [l['지명'] for l in d['장소']]:errors.append(r['사건']+' 장소 없음')
        for name in r['인물'].split():
            if name not in names:errors.append(name+' 인물 누락')
            elif names[name]:
                try:
                    if int(names[name])>int(r['연도']):errors.append(name+' 출생 전 사건')
                except ValueError:errors.append(name+' 연도 형식 확인')
    return errors

def obsolete(p):
    if p.get('상태')!='검토중':return False
    n=str(p.get('화',''))
    if not n.isdigit() or not (1<=int(n)<=len(chap)) or get(int(n))['본문']!=p['이전']:return True
    by_id={f['id']:f for f in d.get('피드백',[])}
    for key in p.get('피드백',[]):
        f=by_id.get(key)
        if f is None or f.get('상태')=='철회':return True
        known=p.get('의견판',{}).get(key)
        if known and known!=f.get('수정'):return True
    return False
def pending_note(f):
    if f.get('상태','미처리')=='미처리':return True
    if f.get('상태')!='제안됨':return False
    return not any(p.get('상태')=='검토중' and f['id'] in p.get('피드백',[]) and not obsolete(p) for p in d.get('수정안',[]))
def notes(n=None):
    """None lists pending changes. A chapter also gets the active persistent rules."""
    for f in d.get('피드백',[]):
        status=f.get('상태','미처리')
        mode=f.get('범위','이번 화만')
        if not f.get('의견','').strip() or status=='철회' or mode=='참고 메모':continue
        if n is None:
            if pending_note(f):yield f
        elif mode=='앞으로도 적용':
            start=f.get('시작') or f.get('시작화') or f.get('화')
            if str(start).isdigit() and 1<=int(start)<=n:yield f
        elif str(f.get('화'))==str(n) and pending_note(f):yield f

def anchored(f,body):
    quote=f.get('인용','')
    if not quote:return True
    return body.count(quote)==1 or body.count(f.get('앞','')+quote+f.get('뒤',''))==1

def feedback_lines(n=None):
    lines=[]
    for f in notes(n):
        message=row({k:v for k,v in f.items() if k!='이력'})
        if f.get('상태')=='제안됨' and pending_note(f):message='[이전 제안 재검토 필요] '+message
        ep=str(f.get('화',''))
        if ep.isdigit() and 1<=int(ep)<=len(chap) and not anchored(f,get(int(ep))['본문']):
            message='[대상 구절 확인 필요] '+message
        lines.append(message)
    return lines or ['해당 의견 없음']

def warnings(n):
    lines=[f"{x['화']}화 직접 수정 또는 기록 누락 · 원문 대조 후 recheck" for x in chap[:n] if stale(x)]
    if n>1:
        previous={str(f['화']) for f in notes() if str(f.get('화')).isdigit() and int(f['화'])<n}
        if previous:lines.append('이전 화 미처리 의견 · '+', '.join(sorted(previous,key=int))+'화. feedback으로 인과관계에 미치는 영향만 판단하고 이번 화 규칙으로 확대하지 않는다.')
    return lines

def handoff(n):
    r=get(n);past=chap[:n-1]
    parts=[f'# 제{n}화 작업본 · 작가 전용','AGENTS.md와 연재편집.md를 적용한다. 아래 설계와 이전의 실제 원고를 구분한다.','## 이번 화',row(r),
           '## 이번 화 미처리 의견과 활성 지속 지침 · 인물 지정 시 그 인물에만 적용']+feedback_lines(n)
    if past:
        parts+=['## 직전 화의 약속과 공개 범위',row(pick(past[-1],('화','상태','다음')+editor)) if past[-1]['본문'] else '직전 화 미집필']
    missing=[q['화'] for q in past if not q['본문']]
    if missing:parts+=['앞선 미집필 회차 '+', '.join(missing)]
    parts+=['## 최근 화말과 복선 진전']+[row(pick(x,['화','화말','복선기록'])) for x in past[-5:] if x['본문']]
    for k in tables:
        if k in d:parts+=['## '+k]+[row(x) for x in d[k]]
    parts+=['## 회차별 진행 기록 · 초안과 확정 구분']+[row(pick(q,['화','상태','요약','변화','공개','다음'])) for q in past if q['본문']]
    parts+=['## 직전 두 회 원문']+[q['본문'] for q in past[-2:]]
    parts+=['## 경고']+warnings(n)+check()
    write(root/'인계.md','\n\n'.join(parts))
def next_chapter():
    return next((i for i,q in enumerate(chap,1) if not q['본문'].strip()),len(chap)+1)
def sync():
    folder=root/'기록'
    write(folder/'누적.md','\n\n'.join(row(pick(r,['화','상태','요약','변화','다음'])) for r in chap if r['본문']) or '집필 전')
    write(folder/'연재.md','\n\n'.join(row(pick(r,('화',)+editor)) for r in chap if r['본문']) or '집필 전')
    for i,r in enumerate(chap,1):
        if r['본문']:write(folder/f'제{i:03d}화.md',r['본문'])
    for k in tables+('피드백',):
        if k in d:write(folder/(k+'.md'),'\n\n'.join(row(r) for r in d[k]))
    handoff(min(next_chapter(),len(chap)))
    exec((root/'build.py').read_text(encoding='utf8'),{'__file__':str(root/'build.py')})
def commit():
    global d,chap
    require(path.read_bytes()==source,'저장 중 원본이 바뀌었습니다. 최신 자료로 대조하세요.')
    try:d=store.save(json.loads(source.decode('utf-8-sig')),d,backup=True)
    except (store.Conflict,ValueError) as e:raise SystemExit('저장 충돌 또는 형식 오류 · '+str(e))
    chap=d['원고']
    sync()
def fingerprint(r):
    return hashlib.sha256(js(r).encode()).hexdigest()
def context(n):
    return fingerprint([chap[:n],list(notes(n)),{k:d.get(k) for k in tables}])
def task(n):
    return root/'작업'/f'{n:03d}.json'
def stamp(n):
    f=task(n)
    write(f.with_suffix('.base'),fingerprint(get(n)))
    write(f.with_suffix('.context'),context(n))
def prepare(n,fresh=False):
    r=get(n)
    handoff(n)
    f=task(n)
    default=pick(r,basic+editor)
    if f.exists():
        try:v=json.loads(f.read_text(encoding='utf-8-sig'))
        except (ValueError,UnicodeError):v=None
        if v!=default and not (isinstance(v,dict) and set(v)==set(basic) and v==pick(r,basic)):
            if not fresh:
                print('기존 미반영 작업을 유지했습니다. 인계.md와 대조하고 보존 후 새로 준비하려면 prepare',n,'--fresh')
                return
            archive=root/'작업'/'보존'/(datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
            archive.mkdir(parents=True,exist_ok=False)
            for suffix in ('.json','.base','.context'):
                src=f.with_suffix(suffix)
                if src.exists():(archive/src.name).write_bytes(src.read_bytes())
            print('기존 작업 보존 ·',archive)
    write(f,js(default))
    stamp(n)
    print(f'인계.md / 작업/{n:03d}.json')
def verify(n):
    f=task(n)
    sig=f.with_suffix('.base')
    require(sig.exists() and sig.read_text(encoding='utf8')==fingerprint(get(n)),'준비 후 본문이 바뀌었거나 작업 서명이 없습니다. 최신 본문과 대조 후 prepare를 다시 진행하세요.')
    snapshot=f.with_suffix('.context')
    if snapshot.exists():require(snapshot.read_text(encoding='utf8')==context(n),'준비 후 설정·이전 원고·의견이 바뀌었습니다. 최신본과 대조한 뒤 prepare를 다시 실행하세요.')
def apply(n,edited,recheck=False):
    r=get(n)
    f=task(n)
    require(f.exists(),'먼저 prepare를 실행하세요.')
    v=json.loads(f.read_text(encoding='utf-8-sig'))
    require(recheck or r['상태']!='확정','확정 원고입니다. 개정안은 propose로 보관하세요.')
    require(isinstance(v,dict) and set(basic)<=set(v)<=set(basic+editor) and v['화']==str(n),'작업 회차 또는 필드 구성 확인')
    require(all(isinstance(t,str) for t in v.values()),'모든 필드는 문자열입니다.')
    needed=basic+editor if edited else basic
    missing=[k for k in needed if not v.get(k,'').strip()]
    require(not missing,'미입력 항목 · '+', '.join(missing))
    verify(n)
    if recheck:require(v['본문']==r['본문'],'recheck는 본문을 변경할 수 없습니다.')
    r.update(v)
    if not recheck or r['상태']=='계획':r['상태']='초안'
    r.pop('재검토',None)
    later=[q['화'] for q in chap[n:] if q['본문']]
    if later:
        item={'주제':f'{n}화 개정 영향','판정':'재검토','처리 제안':'후속 원고 대조 '+','.join(later)}
        if item not in d['검토']:d['검토'].append(item)
    if not recheck:
        errors=check()
        require(not errors,'\n'.join(errors))
    commit()
    stamp(n)
    print('회차 기록 재검토 완료' if recheck else '초안과 회차 기록 반영. 인물·복선 표의 확정은 별도 검토.')
def propose(n,filename,reason,ids):
    r=get(n)
    require(r['본문'].strip() and reason.strip(),'기존 본문과 수정 이유가 필요합니다.')
    new=Path(filename).read_text(encoding='utf-8-sig')
    require(new.strip() and new.strip()!=r['본문'].strip(),'실제 수정된 본문만 제안할 수 있습니다.')
    verify(n)
    pending={f['id']:f for f in notes(n) if pending_note(f)}
    ids=list(dict.fromkeys(ids))
    for key in ids:
        require(key in pending,'이번 회차의 미처리 의견인지 확인하세요 · '+key)
        f=pending[key]
        if str(f['화'])==str(n):require(anchored(f,r['본문']),'대상 구절이 불분명합니다. 인용 부분을 직접 확인하세요.')
    proposals=d.setdefault('수정안',[])
    require(not any(str(x.get('화'))==str(n) and x.get('상태')=='검토중' and not obsolete(x) and x.get('이전')==r['본문'] and x.get('이후')==new for x in proposals),'이미 검토 중인 수정안입니다.')
    now=datetime.now(timezone.utc).isoformat()
    for p in proposals:
        if set(p.get('피드백',[])).intersection(ids) and obsolete(p):
            p.update(상태='거절',처리일=now,처리근거='본문 또는 의견 변경으로 새 수정안 작성')
    for key in ids:pending[key].update(상태='제안됨',근거=reason,수정=now)
    rev={'id':uuid.uuid4().hex,'화':str(n),'이전':r['본문'],'이후':new,'이유':reason,'피드백':ids,
         '의견판':{key:pending[key]['수정'] for key in ids},'상태':'검토중','작성':now}
    proposals.append(rev)
    commit()
    print('수정안 저장 · 원문 유지 ·',rev['id'])
def resolve(key,state,evidence):
    require(state in ('반영','보류') and evidence.strip(),'반영 또는 보류와 근거가 필요합니다.')
    f=next((v for v in notes() if v['id']==key),None)
    require(f,'미처리 수정 의견인지 확인하세요.')
    f.update(상태=state,근거=evidence,수정=datetime.now(timezone.utc).isoformat())
    commit()
    print(key,state)
def confirm(n):
    r=get(n)
    require(r['본문'].strip(),'빈 원고는 확정할 수 없습니다.')
    if r['상태']!='확정':
        r['상태']='확정'
        commit()
    print(f'{n}화 본문 확정 · 설정은 개별 검토')
    if stale(r):print('기록 재검토 필요')
def reader(n):
    r=get(n)
    require(r['본문'].strip(),'본문 없음')
    write(root/'시독'/f'제{n:03d}화.txt',f"제{n}화\n\n"+r['본문'].strip()+'\n')
    print(f'시독/제{n:03d}화.txt')
def review(n):
    r=get(n)
    require(r['본문'].strip(),'본문 없음')
    prev=get(n-1) if n>1 else None
    lines=[f'# {n}화 연재 점검 · 작가 전용','앞 화에서 제안한 행동',prev['첫장면'] or prev['다음'] or '미정' if prev else '첫 화', '실제 도입',r['본문'].strip()[:240],'공개와 비공개를 구분한 회차 기록',row(pick(r,editor)),'최근 마무리 비교']
    for q in chap[max(0,n-3):n]:
        if q['본문']: lines+=[q['화']+'화 · '+q['본문'].strip()[-190:]]
    if n<len(chap) and chap[n]['본문']:lines+=['다음 화 실제 시작',chap[n]['본문'].strip()[:240]]
    lines+=['누락된 편집 항목 · '+(', '.join(k for k in editor if not r[k].strip()) or '없음'),'논리와 재미는 본문과 대조한다. 공개 전 모의 초독용으로 이 파일을 사용하지 않는다.']
    lines+=['## 해당 화 피드백']+feedback_lines(n)+warnings(n)
    write(root/'편집'/f'{n:03d}.md','\n\n'.join(lines))
    print(f'편집/{n:03d}.md')
if __name__=='__main__':
    a=sys.argv[1:] or ['check']
    if a[0]=='prepare' and len(a)<=3 and (len(a)!=3 or a[-1]=='--fresh'):
        prepare(number(a[1]) if len(a)>1 else next_chapter(),a[-1]=='--fresh')
    elif a==['sync']:sync()
    elif a==['check']:
        e=check();print('\n'.join(e) if e else '구조 검사 통과')
        for s in warnings(len(chap)):print(s)
        sys.exit(bool(e))
    elif a[0]=='feedback' and len(a)<=2:
        n=number(a[1]) if len(a)>1 else None
        if n is not None:get(n)
        print('\n\n'.join(feedback_lines(n)))
    elif len(a)>1 and a[0]=='apply':
        require(a[2:] in ([],['--edited']),'apply N [--edited]');apply(number(a[1]),'--edited' in a)
    elif len(a)>=4 and a[0]=='propose':propose(number(a[1]),a[2],a[3],a[4:])
    elif len(a)==4 and a[0]=='resolve':resolve(*a[1:])
    elif len(a)==2 and a[0]=='recheck':apply(number(a[1]),True,True)
    elif len(a)==2 and a[0]=='show':print(js(get(number(a[1]))))
    elif len(a)==2 and a[0] in ('review','reader','confirm'):
        {'review':review,'reader':reader,'confirm':confirm}[a[0]](number(a[1]))
    else:raise SystemExit('prepare [N] [--fresh] / apply N --edited / feedback [N] / propose N 파일 이유 [ID ...] / resolve ID 반영|보류 근거 / recheck N / show N / confirm N / reader N / review N / check / sync')
