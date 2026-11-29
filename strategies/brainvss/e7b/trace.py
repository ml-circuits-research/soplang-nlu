"""brainVSS E7b, Astra's experiment 1: where does the accepted history fall out of the reader's beam, and why?

The reader's decoder (e1/decode.py, unchanged: beam 8, branching within --branch nats) reads a dev message as usual.
After every word step, the script checks which hypotheses are still consistent with the forced history of the
message's first accepted circuit (inputs.mjs's moves): their moves equal the accepted moves so far, where an open
move's `at` (its key in the holder, written back when the constellation closes) is compared only once it has closed.
The accepted history gets no beam slot. At the step where the last consistent hypothesis disappears, the loss is
classified:
  evicted        a consistent expansion was made but ranked below the beam's 8th (logged: its score, the 8th's score,
                 the gap, the step's word position)
  word cap       no consistent expansion survives the within-word cap (4 x beam partial hypotheses), but one does
                 without the cap
  branch filter  only found when the branching limit is lifted (the second-best option was more than --branch nats
                 behind)
  not proposed   not found even then: a greedy decision (claims, gathers, close atoms), the top-two limit on keys,
                 the cap of 3 opens per word, or an action the decoder cannot make (point, reopen)
plus, for a not-proposed or filtered loss, the accepted move the decoder failed to make (its op and, for a close, the
close key or atoms). Messages whose accepted history survives to the end are `kept`.

  python trace.py <model dir> <inputs.jsonl with moves> <stations.jsonl> <out.jsonl> [--n 400] [--seed 3] [--beam 8]
     [--branch 4] [--branch-atoms] [--shard i/k]   (--branch-atoms: decode.py's E7b option, close atoms, gathers and claims branch)
Writes one line per message and prints the summary (summarize with --summary <out.jsonl,...>).
"""
import argparse, json, math, os, random, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'e1'))
import torch


def canon(m, closed):
    m = dict(m)
    if m.get('op') in ('open', 'coord') and m.get('h') not in closed: m.pop('at', None)
    return json.dumps(m, sort_keys=True)


def closed_nodes(H):
    return {h for h, nd in H.S.nodes.items() if getattr(nd, 'status', None) == 'closed'}


def consistent(H, gold):
    """the length of H's moves if they are a prefix of the gold moves (open keys compared once closed), else -1"""
    mv = H.moves
    if len(mv) > len(gold): return -1
    cl = closed_nodes(H)
    for a, b in zip(mv, gold):
        if canon(a, cl) != canon(b, cl): return -1
    return len(mv)


def describe(m):
    if m is None: return 'end'
    op = m.get('op')
    if op == 'close': return 'close' + (' atoms ' + json.dumps(m.get('atoms')) if m.get('atoms') else '')
    if op in ('open', 'coord'): return f"{op} {m.get('t', 'coordination')}"
    if op == 'place': return 'place ' + m.get('key', '?')
    return op


def first_divergence(H, gold):
    """the first accepted move that H does not make (or makes differently), H consistent up to there"""
    cl = closed_nodes(H)
    for i, (a, b) in enumerate(zip(H.moves, gold)):
        if canon(a, cl) != canon(b, cl):
            if a.get('op') in ('open', 'coord') and b.get('op') == a.get('op'):
                return i, f"close key ({b.get('at')} wanted, {a.get('at')} taken) of {describe(b)}"
            return i, describe(b) + f" (took {describe(a)})"
    if len(H.moves) < len(gold): return len(H.moves), describe(gold[len(H.moves)])
    return len(H.moves), 'end'


def trace(R, o, post, beam):
    from decode import Hyp, State
    gold = o['moves']; words, gaps = o['words'], o['gaps']
    R.prepare(words, gaps, post)
    H = Hyp(); H.S = State(words, gaps); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0.0; H.nopen = 0; H.done = False; H.raw = 0.0
    beamset = [H]; lim0 = R.branch_lim
    for step in range(R.n + 1):
        alive = [B for B in beamset if consistent(B, gold) >= 0]
        nxt = []
        for B in beamset:
            if B.done: nxt.append(B); continue
            nxt += R.step_word(B.clone(), beam)
        if not nxt: return {'result': 'no reading', 'step': step}
        nxt.sort(key=lambda x: -x.logp); new = nxt[:beam]
        if all(B.done for B in new) and any(consistent(B, gold) == len(gold) for B in new):
            rank = [i for i, B in enumerate(new) if consistent(B, gold) == len(gold)][0]
            return {'result': 'kept', 'final rank': rank, 'steps': step + 1}
        if any(consistent(B, gold) >= 0 for B in new):
            beamset = new
            if all(B.done for B in beamset): break
            continue
        # the last consistent hypothesis is lost at this step
        pos = min(step, R.n)
        cons = [G for G in nxt if consistent(G, gold) >= 0]
        if cons:
            best = max(cons, key=lambda G: G.logp)
            return {'result': 'evicted', 'word': pos, 'n': R.n, 'score': round(best.logp, 3), 'cutoff': round(new[-1].logp, 3),
                    'gap': round(new[-1].logp - best.logp, 3), 'rank': sorted(nxt, key=lambda x: -x.logp).index(best),
                    'next accepted move': describe(gold[len(best.moves)]) if len(best.moves) < len(gold) else 'end'}
        # no consistent expansion: why? retry from the consistent hyps with the cap lifted, then the branching limit
        def deepest(cands):
            far = max(cands, key=lambda G: (consistent(G, gold) >= 0, len(G.moves)))
            return far
        tried = []
        for G in alive:
            if G.done: continue
            tried += R.step_word(G.clone(), 10 ** 6)
        if any(consistent(G, gold) >= 0 for G in tried):
            cause = 'word cap'
        else:
            R.branch_lim = 1e9; tried2 = []
            for G in alive:
                if not G.done: tried2 += R.step_word(G.clone(), 10 ** 6)
            R.branch_lim = lim0
            cause = 'branch filter' if any(consistent(G, gold) >= 0 for G in tried2) else 'not proposed'
        # the move it failed on: the longest agreement among this step's expansions
        cand = tried or nxt
        best_i, what = -1, ''
        for G in cand:
            i, w = first_divergence(G, gold)
            if i > best_i: best_i, what = i, w
        return {'result': cause, 'word': pos, 'n': R.n, 'failed move': what, 'move index': best_i, 'moves': len(gold)}
    return {'result': 'lost at the end'}


def summary(rows):
    from collections import Counter
    n = len(rows); c = Counter(r['result'] for r in rows)
    out = {'messages': n, 'by result': {k: [v, round(v / n, 4)] for k, v in c.most_common()}}
    ev = [r for r in rows if r['result'] == 'evicted']
    if ev:
        g = sorted(r['gap'] for r in ev)
        out['evicted: score gap to the 8th (nats), quartiles'] = [round(g[len(g) // 4], 2), round(g[len(g) // 2], 2), round(g[3 * len(g) // 4], 2)]
        out['evicted: relative word position, quartiles'] = [round(x, 2) for x in sorted(r['word'] / max(1, r['n']) for r in ev)[len(ev) // 4::max(1, len(ev) // 4)][:3]]
        out['evicted: next accepted move'] = Counter(r['next accepted move'].split(' (')[0] for r in ev).most_common(12)
    np_ = [r for r in rows if r['result'] in ('not proposed', 'branch filter', 'word cap')]
    if np_:
        def kind(w):
            w = w.split(' (took')[0]
            return 'close key' if w.startswith('close key') else w
        out['not kept by the proposals: failed move'] = Counter(kind(r['failed move']) for r in np_).most_common(15)
    by_len = {}
    for r in rows:
        L = r.get('n') or 0
        b = '1-8' if L <= 8 else '9-14' if L <= 14 else '15-22' if L <= 22 else '23+'
        by_len.setdefault(b, Counter())[r['result']] += 1
    out['by length (words)'] = {k: dict(v) for k, v in sorted(by_len.items())}
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('model', nargs='?'); ap.add_argument('inputs', nargs='?'); ap.add_argument('stations', nargs='?'); ap.add_argument('out', nargs='?')
    ap.add_argument('--n', type=int, default=400); ap.add_argument('--seed', type=int, default=3); ap.add_argument('--beam', type=int, default=8)
    ap.add_argument('--branch', type=float, default=4.0); ap.add_argument('--branch-atoms', action='store_true'); ap.add_argument('--shard', default='0/1'); ap.add_argument('--summary')
    a = ap.parse_args()
    if a.summary:
        rows = [json.loads(l) for p in a.summary.split(',') for l in open(p)]
        print(json.dumps(summary(rows), indent=1)); return
    from decode import Reader
    rows = [json.loads(l) for l in open(a.inputs)]
    rows = [o for o in rows if o.get('moves')]
    random.seed(a.seed)
    # length-stratified sample: equal shares from the four length quartiles
    rows.sort(key=lambda o: len(o['words'])); q = len(rows) // 4
    sample = []
    for k in range(4):
        part = rows[k * q:(k + 1) * q if k < 3 else len(rows)]; sample += random.sample(part, min(len(part), a.n // 4))
    sample.sort(key=lambda o: o['mid'])
    si, sk = map(int, a.shard.split('/')); sample = sample[si::sk]
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    R = Reader(a.model, 1); R.branch_lim = a.branch; R.branch_atoms = a.branch_atoms
    res = []
    with open(a.out, 'w') as f:
        for k, o in enumerate(sample):
            t = time.time()
            try: r = trace(R, o, post.get('\u0001'.join(o['words'])), a.beam)
            except Exception as e: r = {'result': 'error', 'error': type(e).__name__ + ': ' + str(e)[:120]}
            r.update(mid=o['mid'], n=r.get('n', len(o['words'])), ms=round(1000 * (time.time() - t)))
            f.write(json.dumps(r) + '\n'); f.flush(); res.append(r)
            if k % 50 == 0: print(k, len(sample), r['result'], r['ms'], flush=True)
    print(json.dumps(summary(res), indent=1))


if __name__ == '__main__':
    main()
