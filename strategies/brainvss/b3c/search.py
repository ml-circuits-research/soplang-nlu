"""brainVSS B3c: a first grouping search with the critic: a chart over contiguous spans (as span-based constituency
parsers: Stern, Andreas and Klein 2017; Kitaev and Klein 2018), on the messages of fresh sample f.

  python search.py <messages.jsonl> <critic run dir> <out.json> [--max-words 80] [--threads 2]

Every span [i, j] of the message is a candidate group. Spans are scored by increasing width, so a span's inside is
known before the span is scored:
  G(i, j)  the best way to cover [i, j] by pieces that are not [i, j] itself: a word left as an own word (value 0) or a
           chosen span [k, l] (value V(k, l)); dynamic programming over the end of the last piece
  V(i, j)  = logit P(real | span [i, j] with the structure of G(i, j): its chosen pieces are its child groups, the rest
           its own words; context star; sizes) + G(i, j)
  P(i, j)  = max(G(i, j), V(i, j))   (best cover of [i, j], the span chosen or not)
The message is covered at the top by chosen spans only (every word is in some group): Top(t) = max_k Top(k-1) +
V(k, t). Backpointers give the chosen groups. Maximising the sum of log-odds is the most probable set of groups if the
critic's decisions were independent; a span's score depends on its inside, which is the best inside found so far
(Viterbi-like: exact for scores that do not depend on the inside, an approximation here).
Only contiguous groups can be produced; the share of label groups that are not contiguous is reported.

--penalty lambda: a span is chosen only when its log-odds exceed lambda (lambda is chosen on the critic's development
messages with --dev, never on fresh f).

Measured against the label (the circuit accepted for the message), rVSS a19b's and spaCy's circuits on the same
messages: exact grouping (the set of the wires' word sets equal to the label's), and group precision, recall, F1.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, gzip, json, os, sys, time
import numpy as np, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from stars3c import Stars, Message, q8, D
from groups import tree_nodes, yld
from critic import Critic

ROOT = '/home/salboaie/work/sopworlds/soplang-nlu/'


def groups_of(tree):
    if not tree: return None
    nodes, _ = tree_nodes(tree)
    return {frozenset(yld(nd)) for nd, _ in nodes if yld(nd)}


class Scorer:
    def __init__(self, run_dir):
        ck = torch.load(os.path.join(run_dir, 'model.pt'), map_location='cpu')
        self.feat = ck['variant'].split('-')[0]
        self.model = Critic(ck['nin'], ck['hidden']); self.model.load_state_dict(ck['state']); self.model.eval()

    def logits(self, M, items):
        """items: [(node, Y)] -> log-odds"""
        rows = []
        for nd, Y in items:
            if self.feat == 'vsa': stars = [M.star(nd), M.context(Y)]
            elif self.feat == 'bow': stars = list(M.bow(Y))
            else: stars = []
            parts = []
            for s in stars:
                a = q8(s).astype(np.float32) * (2 * np.pi / 256) - np.pi
                parts += [np.cos(a), np.sin(a)]
            parts.append(M.sizes(nd, Y).astype(np.float16).astype(np.float32))
            rows.append(np.concatenate(parts))
        with torch.no_grad():
            return self.model(torch.from_numpy(np.stack(rows))).numpy().astype(np.float64)


def chart(M, scorer, penalty=0.0):
    n = M.n
    V = {}; node = {}; Pv = {}; Gback = {}
    def Pget(i, t):
        return 0.0 if t < i else Pv[(i, t)]
    for w in range(1, n + 1):
        cands = []
        for i in range(0, n - w + 1):
            j = i + w - 1
            # G(i, j): last piece is word j (own) or a chosen span [k, j], k > i
            best, arg = Pget(i, j - 1), ('word', j)
            for k in range(i + 1, j + 1):
                v = Pget(i, k - 1) + V[(k, j)]
                if v > best: best, arg = v, ('span', k)
            Gback[(i, j)] = (best, arg)
            # structure of G(i, j): unroll
            own, kids = [], []
            def cover(a, b):            # the pieces of P(a, b)
                if b < a: return
                if (a, b) in V and V[(a, b)] >= Gback[(a, b)][0] and (a, b) != (i, j):
                    kids.append((a, b)); return
                g, (kind, x) = Gback[(a, b)]
                if kind == 'word': cover(a, b - 1); own.append(b)
                else: cover(a, x - 1); kids.append((x, b))
            g, (kind, x) = Gback[(i, j)]
            if kind == 'word': cover(i, j - 1); own.append(j)
            else: cover(i, x - 1); kids.append((x, j))
            kids_nodes = tuple(node[s] for s in kids)
            nd = kids_nodes[0] if (not own and len(kids_nodes) == 1) else (tuple(sorted(own)), kids_nodes)
            node[(i, j)] = nd
            cands.append(((i, j), nd, set(range(i, j + 1)), best))
        lg = scorer.logits(M, [(nd, Y) for _, nd, Y, _ in cands]) - penalty
        for ((i, j), nd, Y, g), l in zip(cands, lg):
            V[(i, j)] = l + g
            Pv[(i, j)] = max(g, V[(i, j)])
    # top: chosen spans only
    top = [0.0] + [None] * n; tb = [None] * (n + 1)
    for t in range(1, n + 1):
        for k in range(0, t):
            v = top[k] + V[(k, t - 1)]
            if top[t] is None or v > top[t]: top[t], tb[t] = v, k
    chosen = set()
    def collect(i, j):            # span [i, j] chosen: itself and the chosen pieces of its inside
        chosen.add(frozenset(range(i, j + 1)))
        stack = [(i, j, True)]
        while stack:
            a, b, inside = stack.pop()
            if b < a: continue
            if not inside and V[(a, b)] >= Gback[(a, b)][0]:
                chosen.add(frozenset(range(a, b + 1))); stack.append((a, b, True)); continue
            g, (kind, x) = Gback[(a, b)]
            if kind == 'word': stack.append((a, b - 1, False))
            else: stack.append((a, x - 1, False)); chosen.add(frozenset(range(x, b + 1))); stack.append((x, b, True))
    t = n
    while t > 0:
        k = tb[t]; collect(k, t - 1); t = k
    return chosen


def prf(pred, gold):
    if pred is None: return 0, 0, len(gold)
    return len(pred & gold), len(pred), len(gold)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('messages'); ap.add_argument('run'); ap.add_argument('out')
    ap.add_argument('--max-words', type=int, default=80); ap.add_argument('--threads', type=int, default=2)
    ap.add_argument('--penalty', type=float, default=0.0, help='a span is worth choosing only if its log-odds exceed this')
    ap.add_argument('--dev', type=int, default=0, help='instead of fresh f: the first N messages of the critic\'s development split (not trained on)')
    a = ap.parse_args()
    torch.set_num_threads(a.threads)
    sample = {s['text'] for s in json.load(gzip.open(RUNS + '/2026-11-28-syntax-benchmark-fresh-f/sample.json.gz'))}
    st = Stars(D); scorer = Scorer(a.run)
    agg = {}; t0 = time.time(); per = []
    ndev = 0
    for mi, line in enumerate(open(a.messages)):
        if a.dev:
            if mi % 100 >= 3: continue
            m = json.loads(line)
            if m['heldout']: continue
            ndev += 1
            if ndev > a.dev: break
        else:
            m = json.loads(line)
            if not m['heldout'] or m['text'] not in sample: continue
        gold = groups_of(m['acc'][0])
        M = Message(st, m['words'], m['gaps'])
        res = {}
        if M.n <= a.max_words:
            t1 = time.time(); res['critic'] = chart(M, scorer, a.penalty); ms = (time.time() - t1) * 1000
        else: res['critic'] = None; ms = 0
        if not a.dev: res['rvss'] = groups_of(m.get('rvss')); res['spacy'] = groups_of(m.get('spacy'))
        contiguous = all(max(g) - min(g) + 1 == len(g) for g in gold)
        for area in (m['area'], 'all'):
            A = agg.setdefault(area, {'messages': 0, 'label all contiguous': 0, 'critic ms': 0.0})
            A['messages'] += 1; A['label all contiguous'] += contiguous; A['critic ms'] += ms
            for name, pred in res.items():
                e = A.setdefault(name, {'exact': 0, 'hit': 0, 'pred': 0, 'gold': 0, 'missing': 0})
                if pred is None: e['missing'] += 1
                e['exact'] += int(pred == gold); h, p, g = prf(pred, gold); e['hit'] += h; e['pred'] += p; e['gold'] += g
        per.append({'text': m['text'], 'area': m['area'], 'exact': {k: int(v == gold) for k, v in res.items()},
                    'critic': sorted(sorted(g) for g in (res['critic'] or [])), 'label': sorted(sorted(g) for g in gold)})
    out = {'run': a.run, 'penalty': a.penalty, 'set': 'dev %d' % a.dev if a.dev else 'fresh f', 'seconds': round(time.time() - t0)}
    for area, A in agg.items():
        r = {'messages': A['messages'], 'label groups all contiguous': A['label all contiguous'],
             'critic ms per message': round(A['critic ms'] / A['messages'], 1)}
        for name in ('critic', 'rvss', 'spacy'):
            if name not in A: continue
            e = A[name]; P = e['hit'] / max(e['pred'], 1); R = e['hit'] / max(e['gold'], 1)
            r[name] = {'exact': e['exact'], 'exact %': round(100 * e['exact'] / A['messages'], 2), 'precision': round(P, 4),
                       'recall': round(R, 4), 'F1': round(2 * P * R / max(P + R, 1e-9), 4), 'no circuit': e['missing']}
        out[area] = r
    print(json.dumps(out, indent=1))
    json.dump(out, open(a.out, 'w'), indent=1)
    with open(a.out.replace('.json', '.per-message.jsonl'), 'w') as fh:
        for p in per: fh.write(json.dumps(p) + '\n')


if __name__ == '__main__':
    main()
