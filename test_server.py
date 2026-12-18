"""Backend regression tests in disposable Korean paths. python test_server.py"""
import copy
import http.client
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit


def run(root):
    command = [sys.executable,'-B','server.py','--no-browser','--port']
    process = subprocess.Popen(command+['0'], cwd=root, stdout=subprocess.PIPE, text=True)
    try:
        url = process.stdout.readline().strip().rstrip('/')
        port = urlsplit(url).port
        assert port is not None
        def request(route, packet=None, origin=url, status=200, host=None):
            conn = http.client.HTTPConnection('127.0.0.1',port,timeout=10)
            headers = {'Origin':origin, 'Content-Type':'application/json'}
            if host:
                headers['Host'] = host
            try:
                if packet is None:
                    conn.request('GET', route, headers=headers)
                else:
                    conn.request('POST',route,json.dumps(packet).encode(),headers)
                response = conn.getresponse()
                body = response.read()
                assert response.status == status, (response.status,body[:250])
                return json.loads(body)
            finally:
                conn.close()
        def get():
            return request('/api/project')['data']
        def save(base, data, **kw):
            return request('/api/save',dict(base=base,data=data,backup=False),**kw)
        initial = (root/'project.json').read_bytes()
        original = get()
        assert initial == (root/'project.json').read_bytes()
        assert request('/api/version')['version'] == request('/api/project')['version']
        assert subprocess.check_output(command+[str(port)], cwd=root, timeout=4, text=True).strip().rstrip('/') == url
        request('/project.json',status=404)
        request('/../store.py', status=404)
        request('/api/save',{},origin='https://example.org',status=403)
        request('/api/save',{},host='example.org',status=403)
        request('/api/save',{},status=400)
        request('/api/restore',dict(name='../project.json',version=''),status=400)
        a,b = copy.deepcopy(original),copy.deepcopy(original)
        a['원고'][0]['본문'] = '첫 문장'
        b['원고'][0]['지시'] = '다음 장면'
        save(original,a)
        data = save(original,b)['data']
        assert data['원고'][0]['본문'] == '첫 문장'
        assert data['원고'][0]['지시'] == '다음 장면'
        assert len(request('/api/backups')['items']) == 1
        stale = copy.deepcopy(original)
        stale['원고'][0]['본문'] = '다른 문장'
        conflict = save(original,stale,status=409)
        assert conflict['data']==get()==data and conflict['conflicts']
        backups = request('/api/backups')['items']
        assert len(backups) == 2
        assert json.loads((root/'백업'/backups[0]).read_bytes()) == stale
        def write_note(i):
            new = copy.deepcopy(data)
            new['피드백'] = [{'id':str(i), '내용':f'{i} 의견'}]
            save(data,new)
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(write_note,range(5)))
        current = get()
        assert len(current['피드백'])==5
        saved = request('/api/save',dict(base=current, data=current,backup=True))
        assert saved['data']==current
        request('/api/restore',dict(name=backups[-1],version=conflict['version']),status=409)
        reverted = request('/api/restore',dict(name=backups[-1],version=saved['version']))
        assert get()==reverted['data']==original
        assert json.loads((root/'백업'/request('/api/backups')['items'][0]).read_bytes()) == current
        print('통과 · 원본 보존, 재실행, 요청 출처, 동시 편집, 충돌본, 자동·수동 백업, 복원')
    finally:
        process.terminate()
        process.wait(timeout=5)


if __name__=='__main__':
    here=Path(__file__).resolve().parent
    with TemporaryDirectory() as path:
        root=Path(path)/'집필실 한글 테스트'
        root.mkdir()
        for file in ['server.py','store.py','project.json']:
            shutil.copy2(here/file,root/file)
        run(root)
