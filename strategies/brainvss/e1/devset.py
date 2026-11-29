"""brainVSS E1: the dev split of the training set as decoder inputs with their gold moves (the messages prep.py leaves
out of training: sha1(text) = 0 mod 100, fresh-f texts excluded as in prep).

  python devset.py <distill19s.jsonl> <fresh-f-inputs.jsonl> <out.jsonl> [--limit N]
out: lines {id, text, words, gaps, moves, origin}
"""
import argparse, hashlib, json


def norm(t):
    return ' '.join(t.lower().split())


ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('exclude'); ap.add_argument('out'); ap.add_argument('--limit', type=int, default=0)
a = ap.parse_args()
ex = set(); exn = set()
for l in open(a.exclude):
    t = json.loads(l)['text']; ex.add(t); exn.add(norm(t))
k = 0
with open(a.out, 'w') as f:
    for l in open(a.src):
        o = json.loads(l); t = o['text']
        if t in ex or norm(t) in exn: continue
        if int(hashlib.sha1(t.encode()).hexdigest()[:8], 16) % 100 != 0: continue
        f.write(json.dumps({'id': f"{o['file']}#{o['row']}", 'text': t, 'words': o['words'], 'gaps': o['gaps'], 'moves': o['moves'], 'origin': o.get('origin')}) + '\n')
        k += 1
        if a.limit and k >= a.limit: break
print(k)
