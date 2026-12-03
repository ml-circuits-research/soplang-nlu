"""Judge distinct new circuits with blind, resumable, size-bounded packets."""
import csv
import hashlib
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

here = Path(__file__).resolve().parent
repo = here.parents[3]
run = Path(sys.argv[1]).resolve()
protocol = repo/'.local-data/official'/run.name/'frozen-c1ca223/tests/benchmark/syntax'
rubric = protocol/'rules.md'
rule_hash = hashlib.sha256(rubric.read_bytes()).hexdigest()
if rule_hash != 'af788036606f0a4b1f3dfab1c79a6101a53ab40c97e89a6a6bae4c491d99740b':
    raise ValueError('Frozen v2 rubric checksum mismatch')
scratch = repo/'.local-data/official'/run.name/('codex-'+rule_hash[:12])
scratch.mkdir(parents=True,exist_ok=True)
target = run/'judging/verdicts.jsonl'


def read(path):
    return [json.loads(s) for s in path.read_text().splitlines()] if path.exists() else []


def git_config(key):
    return subprocess.run(['git','config','--get',key],cwd=repo,capture_output=True,text=True).stdout.strip().casefold()


private = {git_config('user.name'),git_config('user.email'),Path.home().name.casefold()} - {''}
saved = {r['id'] for r in read(target)}
pending = [r for r in read(run/'judging/pending.jsonl') if r['id'] not in saved]
assert len(pending)==len({r['id'] for r in pending})
for text in [*(r['text']+'\n'+r['sop'] for r in pending),
             rubric.read_text(),(protocol/'official/linked-span-rule.md').read_text()]:
    if any(value in text.casefold() for value in private):
        raise ValueError('Private identifier in a proposed judge request')
batches = []
for kind in ['row','span']:
    batch, size = [], 0
    for r in (r for r in pending if r['kind']==kind):
        chars = len(r['text'])+len(r['sop'])
        if batch and (size+chars>65000 or len(batch)>=32):
            batches.append(batch)
            batch,size=[],0
        batch.append(r)
        size+=chars
    if batch: batches.append(batch)


engine = os.getenv('OFFICIAL_JUDGE_ENGINE','codex')


class UsageLimit(Exception):
    pass


def judge(rows):
    key = hashlib.sha256(''.join(r['id'] for r in rows).encode()).hexdigest()
    path = scratch/(key+'.csv')
    output = path.with_suffix('.jsonl')
    with path.open('w',newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['n','text','sop'])
        writer.writerows((i,r['text'],r['sop']) for i,r in enumerate(rows,1))
    if engine=='claude':
        # The pinned rubric with the Claude engine: a copy of the current judge-batch.mjs placed in the frozen tree reads its rules.md.
        args=['node',protocol/'codex/judge-batch-claude.mjs',path,'--mode','verdict','--engine','claude','--rows','32','--out',output]
    else:
        args=['node',protocol/'codex/judge-batch.mjs',path,'--mode','verdict','--model','gpt-6.2-sol','--effort','medium','--rows','32','--out',output]
    if rows[0]['kind']=='span': args += ['--rules-extra',protocol/'official/linked-span-rule.md']
    status=subprocess.run(args,stdout=subprocess.DEVNULL).returncode
    if status==3: raise UsageLimit()
    if status: raise subprocess.CalledProcessError(status,args)
    results = read(output)
    for v in results:
        assert v['grade'] in ['L8','L1','L2','L3','L4','L5','L6'] and 1<=v['n']<=len(rows)
    return [dict(id=rows[v['n']-1]['id'],grade=v['grade'],note=v['note'],rubric=rule_hash[:12],**({'judge':'claude-opus-low'} if engine=='claude' else {})) for v in results]


# Only the coordinator writes the durable ledger. Incomplete packets can be repacked on a subsequent invocation.
with ThreadPoolExecutor(max_workers=int(os.getenv('OFFICIAL_JUDGE_JOBS','4'))) as pool:
    jobs={pool.submit(judge,b):len(b) for b in batches}
    for job in as_completed(jobs):
        verdicts=job.result()
        with target.open('a') as f:
            for v in verdicts:
                if v['id'] not in saved:
                    f.write(json.dumps(v,ensure_ascii=False)+'\n')
                    saved.add(v['id'])
        if not verdicts:
            for future in jobs: future.cancel()
            raise RuntimeError('Judge returned no valid verdict. See the packet log in local scratch.')
if any(r['id'] not in saved for r in pending): sys.exit('Incomplete packet. Resume judge to retry remaining rows.')
