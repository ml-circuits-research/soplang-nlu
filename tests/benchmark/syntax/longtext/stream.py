"""Streaming reading of long texts around the rvss pilot, with safe cuts. rvss's model and code are not changed: this
wrapper drives the pilot's own pieces (decode.Pilot: kinds, expand, readback; core.State: apply, clone) in its own loop.

The reader goes left to right over a window of the text with the beam of reading.json. A candidate cut is a position
c where a hypothesis has just closed a wire and its state is back to the top level: the stack holds only the message
level, nothing is held aside (so no constellation is open and no key waits for a value). A candidate is accepted when
  - every hypothesis of the beam had the same candidate (all agree),
  - for k words after c no hypothesis reopened, pointed to, gathered or claimed a wire made before c (lookahead),
  - the close that made the candidate had a margin >= m over the next best move, in every hypothesis
    (margin = difference of log probabilities).
At an accepted cut the part [start, c) is written from the best hypothesis' moves up to c (replayed on a state of
the part's words alone and read back by the pilot's own read-back), and the reader restarts at c, re-reading the
lookahead words. With --context atlas the restarted reader keeps the previous part's closed constellations in its
state, detached from the message (not reopenable, not gatherable, not claimable): it may point to them (such a pointer
is a cross-cut tie, recorded apart and not written into the part) and the view's "last closed" term sees the last of
them. With --context none (default) it starts fresh, as on a new message.

With agree=d in a configuration, only the hypotheses within d (log probability) of the best must agree (agree=0: the
best alone); without it every hypothesis of the beam must. With alone=1 in a configuration, each part is read again alone by Pilot.read, as one message: the cuts come from the
stream, the parts' circuits from these readings (twice the reading time; stable against reading the messages alone).

  python stream.py <texts.jsonl> <out.jsonl> [--mode stream|separate|whole] [--configs "k=4,m=1;k=8,m=0,ctx=atlas,alone=1"]
                   [--context none|atlas] [--window 128] [--shard i/n] [--half dev|test] [--limit N] [--timeout 600]
                   [--model <dir>]
  out lines: {id, mode, config, parts: [{a, b, nodes, readback, ties}], ms, words, rss_mb, stats, error}
  mode separate: every message read alone by Pilot.read (the strategy's own reading), {id, mode, messages: [{nodes}]}
  mode whole: the whole text as one input, no cut (one window), stopped after --timeout seconds
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, os, re, sys, time, resource
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../..'))
sys.path.insert(0, os.path.join(REPO, 'strategies/rvss/model'))
import numpy as np
from decode import Pilot          # noqa: E402
from core import State            # noqa: E402

REF_OPS = ('reopen', 'point', 'coord', 'claim')


class Timeout(Exception):
    pass


def refs_of(m):
    op = m['op']
    if op == 'reopen': return list(m['chain'])
    if op == 'point': return [m['target']]
    if op == 'coord': return list(m['gather'])
    if op == 'claim': return [m['item']]
    return []


class Hyp:
    __slots__ = ('score', 'S', 'moves', 'h', 'tops', 'bad')

    def __init__(self, score, S, moves, h, tops, bad):
        self.score, self.S, self.moves, self.h, self.tops, self.bad = score, S, moves, h, tops, bad


class Streamer:
    def __init__(self, model_dir):
        self.P = Pilot(model_dir)
        rd = os.path.join(model_dir, 'reading.json')
        how = json.load(open(rd)) if os.path.exists(rd) else {}
        self.beam, self.fit, self.sync = int(how.get('beam', 1)), float(how.get('fit', 0)), bool(how.get('sync', False))

    # ---- one window of reading
    def kinds(self, words, post):
        P = self.P
        return P.sc.kinds(words, P.stations(words, post) if getattr(P.sc, 'hmm', False) else None)

    def beam_read(self, S0, kap, h0, off, final, k, thr, cut=True, deadline=None):
        """read from S0 (at word off) until an accepted cut or the end of the window.
        returns ('cut', c, best, stats) | ('end', None, best, stats) | ('extend', None, None, stats)"""
        P, beam = self.P, self.beam
        NT = len(kap) - 1
        n = S0.n
        guard = k + 8
        hyps = [Hyp(0.0, S0, [], h0, {}, set())]
        rejected = {}
        steps = 0; forced = [0]
        while True:
            if cut:
                acc = self.accept(hyps, k, thr, off, rejected)
                if acc is not None:
                    best = max(hyps, key=lambda b: b.score)
                    return 'cut', acc, best, {'rejected': rejected, 'forced': forced[0]}
            if all(b.S.done() for b in hyps): break
            if not final and cut and min(b.S.p for b in hyps if not b.S.done()) >= n - guard:
                return 'extend', None, None, {'rejected': rejected, 'forced': forced[0]}
            if deadline is not None and time.time() > deadline: raise Timeout()
            steps += 1
            if steps > (10 * (n - off) + 40) * (beam if self.sync else 1): raise RuntimeError('too many moves')
            nxt = []
            live = [b.S.p for b in hyps if not b.S.done()]
            pmin = min(live) if live else None
            for b in hyps:
                S = b.S
                if S.done() or (self.sync and S.p > pmin): nxt.append(b); continue
                out = P.expand(S, kap, NT, b.h, k=3, forced=forced)
                if beam == 1: out = out[:2]
                lps = [o[0] for o in out]
                for i, (lp, m, h2) in enumerate(out[:1] if beam == 1 else out):
                    others = [x for j, x in enumerate(lps) if j != i]
                    margin = lp - max(others) if others else 99.0
                    S2 = S if beam == 1 else S.clone()
                    S2.apply(m)
                    if beam > 1 and S2.since_place > 12 and len(nxt) + len(hyps) > 1: continue
                    if self.fit and m['op'] == 'close': lp += self.fit * P.fitness(S2, S2.last_closed, kap)
                    tops, bad = b.tops, b.bad
                    if m['op'] in REF_OPS and tops:
                        r = refs_of(m)
                        hit = [c for c, (_, _, hc) in tops.items() if c not in bad and any(x < hc for x in r)]
                        if hit: bad = bad | set(hit)
                    if m['op'] == 'close' and len(S2.stack) == 1 and not S2.stack[0].held and off < S2.p < S2.n and S2.p not in tops:
                        tops = dict(tops); tops[S2.p] = (len(b.moves) + 1, margin, h2)
                    nxt.append(Hyp(b.score + lp, S2, b.moves + [m], h2, tops, bad))
            if not nxt:
                # the pilot is stuck (rvss's own "no legal move"): cut at the best hypothesis' latest candidate, even one
                # not accepted (a forced cut, counted apart), so that the rest of the text is still read
                best = max(hyps, key=lambda b: b.score)
                cs = [c for c in best.tops if c > off and all(c not in b.bad for b in [best])]
                if cut and cs: return 'forced', max(cs), best, {'rejected': rejected, 'forced': forced[0]}
                raise RuntimeError('no legal move')
            if self.sync:
                buckets = {}
                for x in sorted(nxt, key=lambda x: -x.score): buckets.setdefault(('done' if x.S.done() else x.S.p), []).append(x)
                hyps = [x for v in buckets.values() for x in v[:beam]]
            else:
                nxt.sort(key=lambda x: -x.score); hyps = nxt[:beam]
        best = max(hyps, key=lambda b: b.score)
        return 'end', None, best, {'rejected': rejected, 'forced': forced[0]}

    agree = None    # None: every hypothesis of the beam must agree; d: only those within d (log probability) of the best

    def accept(self, hyps, k, thr, off, rejected):
        best = max(hyps, key=lambda b: b.score)
        if self.agree is not None: hyps = [b for b in hyps if b.score >= best.score - self.agree]
        for c in sorted(best.tops):
            if c in rejected: continue
            reached = all(b.S.done() or b.S.p >= c + k for b in hyps)
            agree = all(c in b.tops and c not in b.bad for b in hyps)
            if not agree:
                if reached:
                    rejected[c] = 'lookahead' if any(c in b.bad for b in hyps) else 'disagree'
                    continue
                return None
            if not reached: return None
            margin = min(b.tops[c][1] for b in hyps)
            if margin >= thr: return c
            rejected[c] = 'margin'
        return None

    # ---- a part, written from moves
    def part_state(self, words, gaps, moves, a, b, keep):
        """replay the part's moves on a state of words[a:b]; pointers to wires outside the part (handles not in keep)
        are left out and returned as ties"""
        S = State(words[a:b], gaps[a:b + 1])
        ties = []
        for m in moves:
            if m['op'] == 'point' and m['target'] not in keep and m['target'] not in S.nodes:
                ties.append({'from': S.top().h, 'key': m['key'], 'target': m['target'], 'at': a + S.p}); continue
            S.apply(m)
        return S, ties

    def nodes_of(self, S):
        nodes = {str(k): {'type': nd.t, 'words': nd.words, 'atoms': nd.atoms, 'refs': nd.refs, 'parent': nd.parent, 'key': nd.key}
                 for k, nd in S.nodes.items()}
        rb, rb_nodes = self.P.readback(S)
        return (rb_nodes if rb_nodes is not None else nodes), rb

    # ---- a whole text
    def stream(self, words, gaps, post, k, thr, context='none', window=128, cut=True, timeout=None, alone=False):
        N = len(words)
        start, prev = 0, None
        parts, stats = [], {'extends': 0, 'rejected': {}, 'rejected_at': {}, 'forced': 0, 'reread_words': 0, 'max_nodes': 0, 'ties': 0}
        deadline = time.time() + timeout if timeout else None
        while start < N:
            W = window if cut else N
            while True:
                end = min(N, start + W)
                base = prev['a'] if (context == 'atlas' and prev is not None) else start
                kap = self.kinds(words[base:end], post[base:end])
                S0 = State(words[base:end], gaps[base:end + 1]); h0 = 0
                if context == 'atlas' and prev is not None:
                    for m in prev['moves']: S0.apply(m)
                    for c in list(S0.M.children):
                        nd = S0.nodes[c]; nd.parent = None; nd.key = None
                    S0.M.children = []
                    S0.hist = []; S0.since_place = 0; S0.closed_now = set()
                    h0 = prev['h']
                off = start - base
                try:
                    what, c, best, st = self.beam_read(S0, kap, h0, off, end == N, k, thr, cut=cut, deadline=deadline)
                except RuntimeError:
                    # stuck with no candidate to cut at: this part is read greedily (beam 1, where rvss's beam rule that
                    # drops hypotheses moving stars without placing a word does not apply)
                    if self.beam == 1 or not cut: raise
                    keep_beam, self.beam = self.beam, 1
                    try:
                        S0 = State(words[base:end], gaps[base:end + 1])
                        if context == 'atlas' and prev is not None: raise
                        what, c, best, st = self.beam_read(S0, kap, h0, off, end == N, k, thr, cut=cut, deadline=deadline)
                    finally:
                        self.beam = keep_beam
                    stats['greedy_parts'] = stats.get('greedy_parts', 0) + 1
                stats['forced'] += st['forced']
                for x, why in st['rejected'].items():
                    stats['rejected'][why] = stats['rejected'].get(why, 0) + 1; stats['rejected_at'][str(base + x)] = why
                if what != 'extend': break
                stats['extends'] += 1; W *= 2
            if what == 'forced': stats['forced_cuts'] = stats.get('forced_cuts', 0) + 1; stats.setdefault('forced_at', []).append(base + c)
            if what in ('cut', 'forced'):
                idx = best.tops[c][0]; moves = best.moves[:idx]; b = base + c
                stats['reread_words'] += best.S.p - c
            else:
                moves = best.moves; b = N
            keep = {m['h'] for m in moves if m['op'] in ('open', 'coord')}
            Sp, ties = self.part_state(words, gaps, moves, start, b, keep)
            stats['max_nodes'] = max(stats['max_nodes'], len(best.S.nodes)); stats['ties'] += len(ties)
            nodes, rb = self.nodes_of(Sp)
            if alone:
                # the part read again alone, as one message (the cut comes from the stream, the circuit from this reading)
                try:
                    g = list(gaps[start:b + 1])
                    g[0] = re.sub(r'^[.!?\u2026;:,)\]"\'\u201d\u2019]+', '', g[0])     # the previous part's final mark is not this part's
                    r = self.P.read(words[start:b], g, self.beam, post[start:b], fit=self.fit, sync=self.sync)
                    nodes, rb = r['nodes'], r['readback']
                except Exception as e:
                    stats['alone_failed'] = stats.get('alone_failed', 0) + 1
            parts.append({'a': start, 'b': b, 'nodes': nodes, 'readback': rb, 'ties': ties,
                          'margin': None if what == 'end' else round(best.tops[c][1], 3), 'forced': what == 'forced'})
            prev = {'a': start, 'moves': [m for m in moves if not (m['op'] == 'point' and m['target'] not in keep)],
                    'h': max([h0] + [m['h'] + 1 for m in moves if m['op'] in ('open', 'coord')])}
            start = b
        return parts, stats


def plain(o):
    return o.item() if hasattr(o, 'item') else str(o)


def main():
    a = sys.argv[1:]
    src, dst = a[0], a[1]
    opt = lambda name, d=None: a[a.index('--' + name) + 1] if '--' + name in a else d
    mode = opt('mode', 'stream')
    model = opt('model', os.path.join(LOCAL_DATA, 'rvss/model/current'))
    configs = []
    for c in opt('configs', 'k=4,m=1').split(';'):
        kv = dict(x.split('=') for x in c.split(','))
        configs.append({'k': int(kv.get('k', 4)), 'm': float(kv.get('m', 1)), 'context': kv.get('ctx', opt('context', 'none')),
                        'window': int(kv.get('w', opt('window', 128))), 'alone': kv.get('alone', '0') == '1',
                        'agree': float(kv['agree']) if 'agree' in kv else None})
    shard = opt('shard'); half = opt('half'); limit = opt('limit'); timeout = float(opt('timeout', 600))
    texts = [json.loads(l) for l in open(src)]
    if half: texts = [t for t in texts if t.get('half') == half]
    if shard:
        i, n = map(int, shard.split('/')); texts = texts[i::n]
    if limit: texts = texts[:int(limit)]
    St = Streamer(model)
    St.P.read(['warm', 'up'], ['', '', ''], 1, [[], []])
    t_all = time.time()
    with open(dst, 'w') as f:
        for t in texts:
            words, gaps, post = t['words'], t['gaps'], t['stations']
            if mode == 'separate':
                t0 = time.perf_counter(); msgs = []
                for m in t['messages']:
                    try:
                        r = St.P.read(m['words'], m['gaps'], St.beam, m['stations'], fit=St.fit, sync=St.sync)
                        msgs.append({'nodes': r['nodes'], 'readback': r['readback'], 'error': None})
                    except Exception as e:
                        msgs.append({'nodes': None, 'error': str(e)[:200]})
                rec = {'id': t['id'], 'mode': mode, 'messages': msgs, 'ms': round((time.perf_counter() - t0) * 1000, 1), 'words': len(words),
                       'rss_mb': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024}
                f.write(json.dumps(rec, default=plain) + '\n'); f.flush(); continue
            for cfg in configs:
                t0 = time.perf_counter(); St.agree = cfg['agree']
                try:
                    parts, stats = St.stream(words, gaps, post, cfg['k'], cfg['m'], cfg['context'], cfg['window'], cut=(mode != 'whole'), alone=cfg['alone'],
                                             timeout=timeout if mode == 'whole' else None)
                    err = None
                except Timeout:
                    parts, stats, err = None, None, 'timeout after %ds' % timeout
                except Exception as e:
                    parts, stats, err = None, None, '%s: %s' % (type(e).__name__, str(e)[:200])
                rec = {'id': t['id'], 'mode': mode, 'config': cfg, 'parts': parts, 'stats': stats, 'error': err,
                       'ms': round((time.perf_counter() - t0) * 1000, 1), 'words': len(words),
                       'rss_mb': resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024}
                f.write(json.dumps(rec, default=plain) + '\n'); f.flush()
                print(t['id'], cfg, len(words), 'words', rec['ms'], 'ms', 'parts', len(parts or []), err or '', flush=True)
    print('done', len(texts), 'texts', round(time.time() - t_all), 's', flush=True)


if __name__ == '__main__':
    main()
