"""Join reader failures to the original simulated inputs, including rejected training turns."""
from pathlib import Path
from collections import Counter
import gzip,hashlib,json
base=Path(__file__).resolve().parents[2]
batch=base.parent/'sop-llm-dataset/datasets/common/simulation/batches'
dest=base/'tests/fixtures/webmeet'
rows=[]
summary={}
sha=lambda b:hashlib.sha256(b).hexdigest()
for k in ['neutral','refusal','infer']:
    p=batch/'response48'/k/'records.jsonl.gz'
    d=Counter()
    for a in map(json.loads,gzip.open(p)):
        assert a['split']=='train'
        d['attempted']+=1
        if not a['accepted']:
            issue=a['failure']
            assert issue['stage']=='soplang-nlu'
            d['noReading']+=1
            rows.append(dict(group='profile',source=k,id=a['id'],text=issue['partial']['say'],error=issue['error']))
    summary[k]=dict(counts=d,source=str(p.relative_to(batch)),sha256=sha(p.read_bytes()))
for p in sorted((batch/'lookup41/receipts').glob('*.jsonl.gz')):
    d=Counter()
    for a in map(json.loads,gzip.open(p)):
        if not a.get('say'):d['noText']+=1;continue
        d['attempted']+=1
        if a.get('syntax'):
            d['reading']+=1
            if not a.get('accepted'):d['laterRejection']+=1
        elif a.get('error','').startswith('Cannot read committed reply '):
            d['noReading']+=1
            rows.append(dict(group='diagram',source=p.name,id=a['id'],text=a['say'],error=a['error']))
        else:d['other']+=1
    summary[p.name]=dict(counts=d,source=str(p.relative_to(batch)),sha256=sha(p.read_bytes()))
raw=b''.join((json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n').encode() for r in rows)
print(Counter(r['group'] for r in rows),sum((Counter(q['counts']) for k,q in summary.items() if k.endswith('.gz')),Counter()))
for name,content in [('failures.jsonl.gz',gzip.compress(raw,mtime=0)),('sources.json',(json.dumps(dict(sources=summary,rows=len(rows),sha256=sha(raw)),indent=2)+'\n').encode())]:
    p=dest/name
    if p.exists():assert p.read_bytes()==content
    else:p.write_bytes(content)
