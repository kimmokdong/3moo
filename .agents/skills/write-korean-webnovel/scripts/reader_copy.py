"""Print only a closed interval of Korean episode numbers and bodies in UTF-8."""
from pathlib import Path
import json,sys,argparse

def extract(data, first, last):
    if not 1 <= first <= last:
        raise ValueError("회차 범위를 확인하세요.")
    lookup = {}
    for item in data["원고"]:
        n = int(item["화"])
        if first <= n <= last:
            if n in lookup:
                raise ValueError(f"{n}화 중복")
            lookup[n] = item["본문"]
    result = []
    for n in range(first, last+1):
        t = lookup.get(n)
        if not isinstance(t,str) or not t.strip():
            raise ValueError(f"{n}화 원고 없음")
        result.append(f"제{n}화\n\n{t.strip()}")
    return "\n\n".join(result) + "\n"

if __name__=="__main__":
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument("path",type=Path)
    a.add_argument("first",type=int)
    a.add_argument("last",type=int,nargs="?")
    o=a.parse_args()
    try:
        doc=json.loads(o.path.read_text(encoding="utf-8-sig"))
        copy=extract(doc,o.first,o.first if o.last is None else o.last)
    except (ValueError,KeyError,TypeError,OSError) as exc:
        a.error(f"독자본 생성 실패 — {exc}")
    sys.stdout.buffer.write(copy.encode("utf8"))
