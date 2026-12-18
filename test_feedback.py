"""기존 원고·작업본을 건드리지 않고 새 프로세스마다 같은 원본을 읽는지 확인한다."""
import json,shutil,sys,subprocess,tempfile
from pathlib import Path

def put(name, data):
    (t/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
def get(name='project.json'):
    return json.loads((t/name).read_text(encoding='utf8'))
def run(*args,ok=True):
    p=subprocess.run([sys.executable,'-X','utf8','novel.py',*args],cwd=t,encoding='utf8',stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    assert (p.returncode==0)==ok,(args,p.stdout)
    return p.stdout

with tempfile.TemporaryDirectory() as name:
    t=Path(name)/'작가 폴더';t.mkdir()
    for f in ('project.json','store.py','index.html','build.py','novel.py'):
        shutil.copy2(Path(__file__).resolve().parent/f,t/f)
    d=get()
    for r in d['원고'][:3]:
        r.update(상태='계획',본문='',요약='',변화='',다음='')
    d['원고'][0].update(상태='검토',본문='“누구세요?”\n\n한 걸음 물러섰다.',재검토='필요')
    d['원고'][2].update(상태='검토',본문='미완성',재검토='필요')
    d['인물'][0]['설정']='인물수정테스트'
    d['수정안']=[]
    d['피드백']=[dict(id=k,화='1',범위=scope,상태=state,의견='검증용'+k,시작=start,인용=quote)
        for k,scope,state,start,quote in [
            ('this','이번 화만','미처리','1','누구세요'),('all','앞으로도 적용','반영','1',''),
            ('later','앞으로도 적용','미처리','2',''),('end','앞으로도 적용','철회','1',''),
            ('memo','참고 메모','미처리','1',''),('moved','이번 화만','미처리','1','없는 구절')]]
    put('project.json',d)
    assert '기록 누락' in run('check')
    assert '누구세요' in run('show','1')
    assert '검증용this' in run('feedback')
    run('prepare','1')
    m=(t/'인계.md').read_text(encoding='utf8')
    assert '검증용all' in m and '검증용this' in m and '대상 구절 확인 필요' in m
    assert '검증용later' not in m and '검증용end' not in m and '검증용memo' not in m
    assert d==get()
    run('prepare','2')
    m=(t/'인계.md').read_text(encoding='utf8')
    assert '검증용all' in m and '검증용later' in m and '검증용this' not in m and '인물수정테스트' in m
    run('confirm','1')
    run('prepare','1')
    q=get('작업/001.json')
    q.update({k:'기록' for k in q if k not in ('화','본문')})
    q['본문']+='몰래 바뀐 원문'
    put('작업/001.json',q);run('recheck','1',ok=False)
    q['본문']=d['원고'][0]['본문']
    put('작업/001.json',q);run('recheck','1')
    first=get()['원고'][0]
    assert first['상태']=='확정' and first['본문']==q['본문'] and not first.get('재검토')
    (t/'수정 원고.txt').write_text('“누구십니까?”\n\n한 걸음 물러섰다.',encoding='utf8')
    run('propose','1','수정 원고.txt','의견 확인','moved',ok=False)
    run('propose','1','수정 원고.txt','말투 수정','this')
    assert get()['원고'][0]==first and get()['피드백'][0]['상태']=='제안됨'
    assert get()['수정안'][0]['이전']==first['본문'] and get()['수정안'][0]['피드백']==['this']
    run('prepare','1')
    run('propose','1','수정 원고.txt','말투 수정','this',ok=False)
    assert len(get()['수정안'])==1
    run('resolve','moved','보류','구절이 바뀜')
    assert '검증용moved' not in run('feedback')
    run('reader','1')
    assert '검증용' not in (t/'시독/제001화.txt').read_text(encoding='utf8')
    run('prepare','2')
    q=get('작업/002.json');q.update({k:'작성함' for k in q if k!='화'});put('작업/002.json',q)
    d=get();d['피드백'][2]['의견']='새 의견';put('project.json',d)
    run('apply','2','--edited',ok=False)
    run('prepare','2','--fresh')
    assert any(p.read_text(encoding='utf8').find('작성함')>=0 for p in (t/'작업/보존').rglob('002.json'))
    run('sync');run('sync');assert d==get()
    print('통과 · 범위별 인계, 의견 변경, 확정 보호, 재검토, 수정안, 중복 방지, 기존 작업 보존, 시독 격리')
