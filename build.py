"""Generate the separate, read-only author copy. Never overwrite project.json."""
from pathlib import Path
import json, uuid
p=Path(__file__).resolve().parent
s=(p/'index.html').read_text(encoding='utf8')
data=json.loads((p/'project.json').read_text(encoding='utf-8-sig'))
v={k:data[k] for k in ('작품','version','원고','플롯','인물','세계관','장소','연표','복선','지식','검토','근거')}
tmp=p/('.snapshot-'+uuid.uuid4().hex+'.tmp')
try:
    tmp.write_text(s.replace('SEED',json.dumps(v,ensure_ascii=False).replace('<',r'\u003c'),1),encoding='utf8')
    tmp.replace(p/'강호군웅록.html')
finally:
    tmp.unlink(missing_ok=True)
