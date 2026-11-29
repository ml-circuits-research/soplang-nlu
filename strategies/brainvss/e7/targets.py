"""brainVSS E7: the fixed targets S*(circuit) of every candidate of a set, compiled exactly as B0 (sstar.py); no
learned target encoder.
  python targets.py groups <inputs.jsonl> <groups.jsonl,...> <out.npz> [--workers 3]
      training / dev messages: accepted readings (label 1, kind 0), judged rejections (kind 1), one-edit variants
      (kind 2); edit class (0 other, 1 boundary, 2 merge, 3 split, 4 attach)
  python targets.py pool <inputs.jsonl> <pool.jsonl> <out.npz> [--workers 3]
      an evaluation pool (pool.mjs): every candidate of a message with its tree; label 1 when it is an accepted
      reading, 0 when a judge rejected it, -1 when unknown; kind = its source code (pool.mjs)
Writes ph (float16 phases, N x D), mid, lab, kind, edit (and src bits for pools)."""
import argparse, json, os, sys
for _v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ.setdefault(_v, '1')
from multiprocessing import Pool
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
from sstar import compile_tree
from stars import Space

S = None
EDIT = {'boundary': 1, 'merge': 2, 'split': 3, 'attach': 4}


def eclass(e):
    for k, v in EDIT.items():
        if e and e.startswith(k): return v
    return 0


def init():
    global S
    S = Space(1024)


def proc_group(args):
    mid, line = args
    g = json.loads(line); out = []
    for a in g['acc']: out.append((compile_tree(S, a['tree'])[0], 1, 0, 0, 0))
    for n in g['neg']:
        out.append((compile_tree(S, n['tree'])[0], 0, 1 if n['kind'] == 'rejected' else 2, eclass(n.get('edit')), 0))
    return mid, out


def proc_pool(args):
    mid, line = args
    g = json.loads(line); out = []
    for c in g['cands']:
        if c.get('tree') is None: continue
        out.append((compile_tree(S, c['tree'])[0], c['lab'], c['kind'], eclass(c.get('edit')), c['src']))
    return mid, out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('mode'); ap.add_argument('inputs'); ap.add_argument('src'); ap.add_argument('out')
    ap.add_argument('--workers', type=int, default=3)
    a = ap.parse_args()
    mid_of = {}
    for l in open(a.inputs):
        o = json.loads(l); mid_of[o['text']] = o['mid']
    jobs = []
    for f in a.src.split(','):
        for l in open(f):
            t = json.loads(l)['text']
            if t in mid_of: jobs.append((mid_of[t], l))
    PH, MID, LAB, KIND, EDT, SRC = [], [], [], [], [], []
    with Pool(a.workers, initializer=init) as pool:
        for mid, out in pool.imap(proc_group if a.mode == 'groups' else proc_pool, jobs, chunksize=32):
            for v, lab, kind, ed, src in out:
                PH.append(np.angle(v).astype(np.float16)); MID.append(mid); LAB.append(lab); KIND.append(kind); EDT.append(ed); SRC.append(src)
    np.savez(a.out, ph=np.stack(PH), mid=np.array(MID, np.int64), lab=np.array(LAB, np.int64), kind=np.array(KIND, np.int64),
             edit=np.array(EDT, np.int64), src=np.array(SRC, np.int64))
    print(json.dumps({'messages': len(set(MID)), 'targets': len(MID), 'accepted': int(sum(x == 1 for x in LAB)),
                      'rejected': int(sum(k == 1 for k in KIND)), 'variants': int(sum(k == 2 for k in KIND))}))
