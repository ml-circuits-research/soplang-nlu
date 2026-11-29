"""brainVSS root cause: E1c reads alone, greedy, with an oracle that supplies ONE class of gate decisions.

The reader is decode.Reader (imported, not changed), read with --beam 1 --branch 0: every decision takes its best
option, so a message's reading is fixed by its decisions one by one, and an oracle that overrides a class of decisions
changes nothing else. An oracle acts only while the reading is still on the label's path (the same operations so far:
open with its type, coordination with its gathered stars, claim with its star, place, close; keys, close atoms and the
holder key are not compared, they stay the reader's). Classes (the --modes list, joined with +):

  c0     the first close decision at a word: does the wire on top close before this word, or stay
  cl     the later close decisions at a word: after one wire closed, does the next one close too (the level reached)
  on     the open gate, open or not: does this word open a wire here (the count of opens), the type is the reader's
  ot     the open gate, the type of what opens, where the reader opens and the label opens too
  multi  restrict the classes above to the words where the label closes 2+ wires or opens 2+ wires
  single restrict them to the other words
  key    the key of every placed word (not a gate: to see how much grouping is lost through a wrong key before it)
  kw     restrict them to the words where the label opens a coordination inside another wire (not at message level)
  notkw  restrict them to the other words

  python oracle_decode.py <model dir> <inputs.jsonl> <stations,...> <gold moves.jsonl> <out prefix> --modes base,c0+cl,... [--shard i/k]
Writes <out prefix>.<mode>.jsonl (lines {id, text, moves, error}). A message whose plain greedy reading already has the
label's operations is not read again (no oracle can change it).
"""
import argparse, json, math, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
import torch
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1')
import importlib.util
_sp = importlib.util.spec_from_file_location('e1decode', '/home/salboaie/work/sopworlds/soplang-nlu/strategies/brainvss/e1/decode.py')
Dc = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(Dc)
from prep import KEYS, OPEN_LAB
from core import State
KI = Dc.KI; SINGLE_WORD = Dc.SINGLE_WORD


def skel(m):
    op = m['op']
    if op == 'open': return ('O', m['t'])
    if op == 'coord': return ('K', tuple(sorted(m['gather'])))
    if op == 'claim': return ('c', m['item'])
    if op == 'place': return ('P',)
    if op == 'close': return ('C',)
    if op == 'reopen': return ('R', tuple(m['chain']))
    return ('p', m['target'])


class OracleReader(Dc.Reader):
    def set_gold(self, moves, n, mode):
        self.gs = [skel(m) for m in moves]; self.gm = moves; self.mode = set(mode.split('+')) if mode != 'base' else set()
        # per word segment: leading closes, opens, a coordination opening inside another wire
        self.segcls = []; seg = []; depth = 0; d0 = 0
        for s in self.gs + [None]:
            if s is None or s[0] == 'P':
                k = 0
                while k < len(seg) and seg[k][0] == 'C': k += 1
                nop = sum(1 for x in seg if x[0] in 'OK')
                dd = d0; kw = False
                for x in seg:
                    if x[0] == 'C': dd -= 1
                    elif x[0] == 'K': kw = kw or dd > 0; dd += 1
                    elif x[0] == 'O': dd += 1
                self.segcls.append(dict(multi=(k >= 2 or nop >= 2), kw=kw)); seg = []; d0 = depth
                if s is None: break
                continue
            seg.append(s)
            if s[0] == 'C': depth -= 1
            elif s[0] in 'OK': depth += 1
            d0 = d0 if seg[:-1] else d0
        # depth before each segment
        self.forced = 0

    def gold_next(self, H):
        """the label's next operation when the reading is still on the label's path, else None"""
        mv = H.moves; i = len(mv)
        if i >= len(self.gs): return None
        for a, g in zip(mv, self.gs):
            if skel(a) != g: return None
        return self.gs[i]

    def word_ok(self, H):
        c = self.segcls[min(H.S.p, len(self.segcls) - 1)]
        m = self.mode
        if 'multi' in m and not c['multi']: return False
        if 'single' in m and c['multi']: return False
        if 'kw' in m and not c['kw']: return False
        if 'notkw' in m and c['kw']: return False
        return True

    def cascade_index(self, H):
        """closes already taken at this word, with nothing opened at it yet (-1: something opened at this word)"""
        k = 0
        for m in reversed(H.moves):
            if m['op'] == 'place': break
            if m['op'] != 'close': return -1
            k += 1
        return k

    def step_word(self, H0, beam):
        """decode.Reader.step_word, with the oracle's overrides of the close gate and of the open gate (marked ORACLE)"""
        branch_lim = self.branch_lim
        out = []; todo = [(H0, 'C')]; n = self.n; guard = 0
        while todo:
            guard += 1
            if guard > 200: break
            H, phase = todo.pop()
            S = H.S; at_end = S.p >= n; E = S.top(); h = E.h
            if phase == 'C':
                if at_end:
                    if self.closable(S): todo += [(G, 'C') for G in self.do_close(H, branch=False)]; continue
                    if h == 'M' and not E.held: H.done = True; out.append(H); continue
                    todo.append((H, 'O')); continue
                if self.closable(S) and self.can_close(S, h):
                    lp, gates = self.run([self.ctx(H, h, ('w', S.p), 'PLACE')])
                    g = float(gates[0, 0])
                    # ORACLE: the close gate
                    if self.mode & {'c0', 'cl'} and self.word_ok(H):
                        gn = self.gold_next(H)
                        if gn is not None:
                            ci = self.cascade_index(H)
                            if ('c0' in self.mode and ci <= 0) or ('cl' in self.mode and ci >= 1):
                                g2 = 30.0 if gn[0] == 'C' else -30.0
                                if (g2 > 0) != (g > 0): self.forced += 1
                                g = g2
                    lc, ls = -math.log1p(math.exp(-g)), -math.log1p(math.exp(g))
                    if lc > ls - branch_lim:
                        G = H.clone(); G.logp += lc
                        todo += [(K, 'C') for K in self.do_close(G, branch=True)]
                    if ls > lc - branch_lim:
                        G = H.clone(); G.logp += ls
                        todo.append((G, 'O'))
                    continue
                todo.append((H, 'O')); continue
            s = ('w', min(S.p, n))
            lp, gates = self.run([self.ctx(H, h, s, 'PLACE')])
            ol = gates[0, 1:6].clone()
            if h == 'M' and not at_end: ol[0] = -1e9
            if at_end and E.held: ol[0] = -1e9
            if at_end and h != 'M' and not E.held: ol[1:] = -1e9
            X = S.node(h)
            cands = [c for c in X.children if S.nodes[c].status == 'closed' and not (X.t == 'coordination' and S.nodes[c].key == 'conjunct')] + list(E.held)
            if not cands: ol[4] = -1e9
            if H.nopen >= 3: ol[1:] = -1e9
            if ol.max() < -1e8: ol[0] = 0.0
            # ORACLE: the open gate
            if self.mode & {'on', 'ot'} and self.word_ok(H):
                gn = self.gold_next(H)
                if gn is not None and gn[0] in 'OKP':
                    lab = 0 if gn[0] == 'P' else 4 if gn[0] == 'K' else OPEN_LAB.index(gn[1])
                    before = int(ol.argmax()); ol2 = ol.clone()
                    if 'on' in self.mode:
                        if lab == 0: ol2[1:] = -1e9
                        elif ol2[1:].max() > -1e8: ol2[0] = -1e9
                    if 'ot' in self.mode and lab > 0 and int(ol2.argmax()) > 0 and ol2[lab] > -1e8:
                        keep = ol2[lab].clone(); ol2[1:] = -1e9; ol2[lab] = keep
                    if ol2.max() > -1e8:
                        ol = ol2
                        if int(ol.argmax()) != before: self.forced += 1
            lo = torch.log_softmax(ol, -1)
            best = float(lo.max())
            for i in torch.argsort(lo, descending=True).tolist():
                if lo[i] < -1e8 or lo[i] < best - branch_lim: break
                if i == 0:
                    if at_end:
                        if h == 'M': G = H.clone(); G.logp += float(lo[0]); G.done = True; out.append(G)
                        continue
                    l = lp[0].clone()
                    for k in SINGLE_WORD:
                        if not self.place_ok(S, h, k): l[KI[k]] = -1e9
                    kb = torch.argsort(l, descending=True)[:2].tolist()
                    # ORACLE: the word's key
                    if 'key' in self.mode and self.word_ok(H):
                        gn = self.gold_next(H)
                        if gn is not None and gn[0] == 'P':
                            gk = KI.get(self.gm[len(H.moves)]['key'])
                            if gk is not None and l[gk] > -1e8:
                                if kb[0] != gk: self.forced += 1
                                kb = [gk]
                    for j, ki in enumerate(kb):
                        if l[ki] < -1e8 or (j > 0 and l[ki] < l[kb[0]] - branch_lim): continue
                        G = H.clone(); G.logp += float(lo[0]) + float(l[ki])
                        mv = {'op': 'place', 'key': KEYS[ki]}; G.S.apply(mv); G.moves.append(mv); G.nopen = 0
                        out.append(G)
                else:
                    G = H.clone(); G.logp += float(lo[i])
                    todo += [(K, 'C') for K in self.do_open(G, OPEN_LAB[i], force_claim=at_end)]
            if len(todo) > 4 * beam:
                todo.sort(key=lambda x: x[0].logp + x[0].raw); todo = todo[-4 * beam:]
        return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('model'); ap.add_argument('inputs'); ap.add_argument('stations'); ap.add_argument('gold'); ap.add_argument('out')
    ap.add_argument('--modes', required=True); ap.add_argument('--shard', default='0/1'); ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--base', default='', help='a base file already written (jsonl): the plain greedy readings are taken from it')
    ap.add_argument('--skip', default='', help='a json list of texts already read: left out')
    ap.add_argument('--shuffle', type=int, default=0, help='read the messages in a random order with this seed (a run stopped early is then a random sample)')
    a = ap.parse_args()
    post = {}
    for f in a.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    gold = {}
    for l in open(a.gold):
        o = json.loads(l); gold[o['text']] = o
    R = OracleReader(a.model, 1); R.branch_lim = 0.0; R.branch_atoms = False
    si, sk = map(int, a.shard.split('/'))
    rows = [json.loads(l) for l in open(a.inputs)]
    if a.skip:
        done = set(json.load(open(a.skip))); rows = [r for r in rows if r['text'] not in done]
    if a.shuffle:
        import random
        random.Random(a.shuffle).shuffle(rows)
    if a.limit: rows = rows[:a.limit]
    rows = rows[si::sk]
    modes = a.modes.split(',')
    assert modes[0] == 'base'
    base = {}
    if a.base:
        for l in open(a.base):
            d = json.loads(l); base[d['text']] = d
    outs = {m: open('%s.%s.part%d.jsonl' % (a.out, m, si), 'w') for m in modes if not (m == 'base' and a.base)}
    t0 = time.time(); reread = 0
    for k, o in enumerate(rows):
        g = gold.get(o['text'])
        res0 = None; same = False
        for m in modes:
            if m != 'base' and (same or g is None):
                outs[m].write(json.dumps(dict(res0, forced=0)) + '\n'); continue
            if m == 'base' and a.base:
                res0 = base[o['text']]
                same = g is not None and res0['moves'] is not None and [skel(x) for x in res0['moves']] == [skel(x) for x in g['moves']]
                reread += int(not same); continue
            res = {'id': o.get('id'), 'text': o['text']}
            try:
                R.set_gold(g['moves'] if g else [], len(o['words']), m if g else 'base')
                fin = R.read(o['words'], o['gaps'], post.get('\u0001'.join(o['words'])), 1)
                res.update(moves=fin[0].moves, error=None, forced=R.forced)
            except Exception as e:
                res.update(moves=None, error=type(e).__name__ + ': ' + str(e)[:200], forced=R.forced)
            if m == 'base':
                res0 = res
                same = g is not None and res['moves'] is not None and [skel(x) for x in res['moves']] == [skel(x) for x in g['moves']]
                reread += int(not same)
            outs[m].write(json.dumps(res) + '\n')
        for f in outs.values(): f.flush()
        if k % 50 == 0: print(k, len(rows), 'read again', reread, round(time.time() - t0), 's', flush=True)
    for f in outs.values(): f.close()


if __name__ == '__main__':
    main()
