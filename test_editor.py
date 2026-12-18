"""python test_editor.py · 별도 임시 사본만 사용한다."""
import json,shutil,sys,subprocess,tempfile
from pathlib import Path
base=Path(__file__).resolve().parent
def run(*args,ok=True):
    p=subprocess.run([sys.executable,'novel.py',*args],cwd=t,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    assert (p.returncode==0)==ok,(args,p.stdout)
def read(p):
    return json.loads((t/p).read_text(encoding='utf8'))
def save(p,data):
    (t/p).write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
with tempfile.TemporaryDirectory() as name:
    t=Path(name)
    for n in ('project.json','index.html','build.py','novel.py','store.py'):shutil.copy2(base/n,t/n)
    b=read('project.json')
    b['원고']=b['원고'][:3]
    for r in b['원고']:
        for k in ['본문','요약','변화','다음']:r[k]=''
        r['상태']='계획'
        for key in ['기대','보상','공개','속사정','화말','첫장면','복선기록']:r.pop(key,None)
    save('project.json',b)
    run('check');run('prepare','1');run('reader','1',ok=False)
    a='작업/001.json'
    data=read(a)
    data.update(본문='한 점만 더요.',요약='생선을 받는다',변화='호칭 변화',다음='대답을 듣는다')
    save(a,data);run('apply','1','--edited',ok=False)
    assert read('project.json')==b
    data.update(기대='가족과 마주하기',보상='직접 청했다',공개='호칭',속사정='외부비공개시험',화말='밥그릇을 내민다',첫장면='동생의 젓가락',복선기록='없음')
    save(a,data);run('apply','1','--edited')
    run('reader','1');run('review','1');run('prepare','2')
    assert (t/'시독/제001화.txt').read_text(encoding='utf8')=='제1화\n\n한 점만 더요.\n'
    assert '외부비공개시험' in (t/'편집/001.md').read_text(encoding='utf8')
    assert '동생의 젓가락' in (t/'인계.md').read_text(encoding='utf8')
    assert list((t/'백업').glob('*.json'))
    assert '한 점만 더요.' in (t/'강호군웅록.html').read_text(encoding='utf8')
    data.update(화='2',본문='두 번째',속사정='다음화 비공개')
    save('작업/002.json',data);run('apply','2','--edited')
    run('prepare','1');data=read(a);data.update(본문='한 점 더요.'); save(a,data);run('apply','1','--edited')
    assert '후속 원고 대조 2' in read('project.json')['검토'][-1]['처리 제안']
    x=read('project.json'); x['원고'][0]['본문']='수동 편집';save('project.json',x);run('apply','1','--edited',ok=False)
    assert x==read('project.json')
    x['원고'][0]['상태']='확정';save('project.json',x);run('apply','1','--edited',ok=False)
    assert x==read('project.json')
    print('통과 · 구형 자료, 누락 검사, 저장과 백업, 시독 격리, 편집 보고서, 다음 화 인계, 후속 검토, 변경 충돌, 확정본 보호')
