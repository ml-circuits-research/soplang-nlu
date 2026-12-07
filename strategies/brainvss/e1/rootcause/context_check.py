"""brainVSS root cause: does the decoder give the gates the context they were trained on?

For every fresh-f message the label's moves are walked twice: through the training records (prep.py, train.forward) and
through the decoder's own state (decode.Reader.ctx), and the close-gate and open-gate scores of the two are compared at
every gate decision. A decision is "same members" when the constellation asked has as many members in the decoder's
state as in the training record (prep.py's nb: the longest prefix of the constellation's FINAL rows already members).
They differ when a closed star sits in the constellation for now and leaves it later (a conjunct, before its
coordination opens and gathers it): the record does not show it, the decoder does.

  python context_check.py <run dir> <out.json> [--limit N]
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import sys, json, argparse, collections
import numpy as np, torch
sys.path.insert(0, 'strategies/rvss/model'); sys.path.insert(0, 'strategies/brainvss/e1')
import train as T, importlib.util
_sp = importlib.util.spec_from_file_location('e1decode', 'strategies/brainvss/e1/decode.py'); Dc = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(Dc)
from model import E1, Data, word_stars, gap_stars
from prep import K, C_KIND, C_LAB, C_STOK, C_MSG, C_NB, C_X, OPEN_LAB
from core import State


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('run'); ap.add_argument('out'); ap.add_argument('--limit', type=int, default=0); ap.add_argument('--kw-first', action='store_true'); ap.add_argument('--data', default=LOCAL_DATA + '/brainvss/e1/v3', help='the records (v4: prep.py --live)')
    a_ = ap.parse_args()
    torch.set_num_threads(2)
    E = LOCAL_DATA + '/brainvss/e1'; md = a_.run
    ck = torch.load(md + '/model.pt', map_location='cpu', weights_only=False); a = ck['args']
    EV = Data(a_.data + '/fresh-f'); W = torch.as_tensor(word_stars(EV.vocab, 1024)); G = torch.as_tensor(gap_stars(EV.gvocab, 1024))
    m = E1(1024, W, G, holder=a.get('holder', False), stack=a.get('stack', False), coord=a.get('coord', False), rp=a.get('rp', False), starread=a.get('starread', 0),
               starread_lin=a.get('starread_lin', False), look_lex=a.get('look_lex', False), C=a.get('C', 64), C2=a.get('C2', 64), CK=a.get('CK', 64))
    m.load_state_dict({k: v for k, v in ck['state'].items() if k not in ('W', 'G')}, strict=False); m.eval()
    R = Dc.Reader(md); R.branch_lim = 3
    post = {}
    for l in open(LOCAL_DATA + '/rvss/model/stations-fresh-f.jsonl'):
        o = json.loads(l); post[o['key']] = o['post']
    gold = {}
    for l in open(LOCAL_DATA + '/brainvss/b1/fresh-f.jsonl'):
        o = json.loads(l); gold[o['text']] = o
    texts = json.load(open(a_.data + '/fresh-f.texts.json'))
    order = list(range(len(texts)))
    if a_.kw_first:                 # the messages whose label opens a coordination inside a clause or relation first
        mc = json.load(open(LOCAL_DATA + '/brainvss/rootcause/message-class.json'))
        order.sort(key=lambda i: (not mc[texts[i]].startswith('B.'), i))
    if a_.limit: order = order[:a_.limit]
    n_msg = len(order)
    C = collections.Counter(); rows = []; maxdiff_same = []; examples = collections.defaultdict(list)
    def dump():
        res = {}
        for k in sorted({k[:3] for k in C}):
            n_ = C[k + ('n',)]
            res[' | '.join(k)] = dict(n=n_, right_with_training_record=C[k + ('right with the training record',)], right_with_decoder_context=C[k + ('right with the decoder context',)],
                                      right_with_training_record_pct=round(100 * C[k + ('right with the training record',)] / n_, 2),
                                      right_with_decoder_context_pct=round(100 * C[k + ('right with the decoder context',)] / n_, 2),
                                      score_differs_pct=round(100 * C[k + ('score differs by more than 0.05',)] / n_, 2))
        md_ = np.array(maxdiff_same)
        res['score difference where the members are the same'] = dict(n=len(md_), median=float(np.median(md_)), p99=float(np.quantile(md_, 0.99)), max=float(md_.max()),
                                                                      share_over_0_05=float((md_ > 0.05).mean()))
        res['messages'] = done; res['examples'] = {k: v[:6] for k, v in examples.items()}
        json.dump(res, open(a_.out, 'w'), indent=1)
        return res
    done = 0
    for mi in order:
        o = gold[texts[mi]]
        with torch.no_grad():
            b = EV.batch(np.array([mi]), 'cpu'); out = T.forward(m, b, want_cos=False)
        rec = b['rec']; kind = rec[:, C_KIND]
        gate_recs = [i for i in range(len(rec)) if int(kind[i]) in (K['CLOSE'], K['OPEN'])]
        rp_recs = [i for i in range(len(rec)) if int(kind[i]) in (K['REOPEN'], K['POINT'], K['POINTC'])] if m.rp else []
        qr = 0
        R.prepare(o['words'], o['gaps'], post.get('\u0001'.join(o['words'])))
        H = Dc.Hyp(); H.S = State(o['words'], o['gaps']); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0; H.nopen = 0; H.done = False; H.raw = 0
        S = H.S; n = S.n; q = 0; phase = 'C'
        moves = o['moves']
        def take(kindname, h, label):
            nonlocal q
            i = gate_recs[q]; q += 1
            assert int(kind[i]) == K[kindname] and int(rec[i, C_LAB]) == label, (kindname, label, int(kind[i]), int(rec[i, C_LAB]))
            _, g = R.run([R.ctx(H, h, ('w', min(S.p, n)), 'PLACE')])
            nmem = len(R.members(H, h)) if (h != 'M' or R.mwire) else 0
            same = nmem == int(rec[i, C_NB])
            if kindname == 'CLOSE':
                tr, de = float(out['gates'][i, 0]), float(g[0, 0])
                d = abs(tr - de); r_tr, r_de = (tr > 0) == (label == 1), (de > 0) == (label == 1)
            else:
                trv = out['open'][i]; dev_ = g[0, 1:6].clone()
                if m.rp: dev_ = torch.cat([dev_, g[0, Dc.G_REOPEN:Dc.G_REOPEN + 1]])
                if h == 'M' and S.p < n: dev_[0] = -1e9
                d = float((trv - dev_).abs().masked_fill(trv < -1e8, 0).max()); r_tr, r_de = int(trv.argmax()) == label, int(dev_.argmax()) == label
            return i, same, d, r_tr, r_de
        def rp_check(kindname, cands, col, target):
            """--rp records: the training forward's score against the decoder's, for each candidate (or the point gate)"""
            nonlocal qr
            for h_, s_, r_ in cands:
                i = rp_recs[qr]; qr += 1
                assert int(kind[i]) == K[kindname], (kindname, int(kind[i]))
                _, g = R.run([R.ctx(H, h_, s_, kindname, rank=min(r_, 7))])
                if col is None: d = float((out['point'][i, 1:] - g[0, Dc.G_POINT:Dc.G_POINT + 4]).abs().max())
                else: d = abs(float(out['gates'][i, col]) - float(g[0, col]))
                cls = (kindname + ' records', 'all', '-')
                C[cls + ('n',)] += 1; C[cls + ('score differs by more than 0.05',)] += int(d > 0.05); maxdiff_same.append(d)
        for j, mv in enumerate(moves):
            op = mv['op']; E_ = S.top(); h = E_.h; at_end = S.p >= n
            nxt_coord = False
            for mv2 in moves[j:]:
                if mv2['op'] in ('coord',): nxt_coord = True; break
                if mv2['op'] != 'close': break
            res = []
            if op == 'close':
                if phase == 'O': phase = 'C'
                if not at_end: res.append(('close gate, label close',) + take('CLOSE', h, 1))
                # the decoder needs the closed star's kind
                mem = R.members(H, h); aY = R.sub_min(S, h)
                terms = torch.stack([R.m.R[Dc.KI[x[2]]] * R.m.Zs(torch.tensor([x[0] - aY]))[0] * x[3] for x in mem]).sum(0, keepdim=True)
                with torch.no_grad(): piY = R.m.const_kind(terms)[0]
                t = S.node(h).t
                H.kind[h] = (piY, R.m.T[Dc.TYP.index(t)] * (piY.to(torch.complex64) @ R.KC), piY @ R.m.thPC)
            elif op == 'claim' and j > 0 and moves[j - 1]['op'] in ('open', 'coord', 'claim'):
                pass                      # prep.py takes the claims with their open: no gate is asked before them
            else:
                if phase == 'C':
                    if not at_end and h != 'M' and not E_.held and (S.node(h).words or S.node(h).children):
                        res.append(('close gate, label stay',) + take('CLOSE', h, 0))
                    phase = 'O'
                if op in ('open', 'coord'):
                    lab = OPEN_LAB.index(mv['t']) if op == 'open' else OPEN_LAB.index('coordination')
                    res.append(('open gate, label ' + OPEN_LAB[lab],) + take('OPEN', h, lab)); phase = 'C'
                    # claims follow at once
                elif op == 'place':
                    res.append(('open gate, label none',) + take('OPEN', h, 0)); phase = 'C'
                elif op == 'reopen' and m.rp:
                    res.append(('open gate, label reopen',) + take('OPEN', h, Dc.REOPEN_LAB)); phase = 'O'
                    rp_check('REOPEN', [(c, ('w', S.p), r) for r, c in enumerate(Dc.reopen_cands(S))], Dc.G_RCHOICE, mv['chain'][-1])
                elif op in ('reopen', 'point'): phase = 'C'
                elif op == 'claim': phase = 'C'
            for name, i, same, d, r_tr, r_de in res:
                cls = (name, 'same members' if same else 'members differ', 'a coordination opens next' if nxt_coord else 'no coordination next')
                C[cls + ('n',)] += 1; C[cls + ('right with the training record',)] += int(r_tr); C[cls + ('right with the decoder context',)] += int(r_de)
                C[cls + ('score differs by more than 0.05',)] += int(d > 0.05)
                if same: maxdiff_same.append(d)
                if (not same and not nxt_coord) or (same and d > 0.05):
                    w = o['words']; pp = min(S.p, n - 1)
                    examples[('members differ, no coordination next' if not same else 'same members, score differs') + ' | ' + name].append(
                        dict(text=' '.join(w[:pp]) + ' >>' + w[pp] + '<< ' + ' '.join(w[pp + 1:]), wire=S.node(h).t, diff=round(d, 3), move=mv['op']))
            if op == 'point' and m.rp and j > 0 and moves[j - 1]['op'] in ('open', 'coord', 'claim') and mv['key'] in Dc.POINT_KEYS:
                rp_check('POINTC', [(c, ('w', min(S.p, n)), r) for r, c in enumerate(Dc.point_cands(S, mv['key']))], Dc.G_PCHOICE, mv['target'])
            S.apply(mv)
            if op in ('open', 'coord'): H.openidx[mv['h']] = j
            if m.rp and op in ('open', 'coord', 'claim') and not (j + 1 < len(moves) and moves[j + 1]['op'] == 'claim'):   # claims follow an open
                rp_check('POINT', [(S.top().h, ('w', min(S.p, n)), 0)], None, None)
        done += 1
        if done % 100 == 0: print(done, n_msg, flush=True); dump()
    res = dump()
    for k, v in res.items():
        if k != 'examples': print(k, v)
    return
    res = {}
    for k in sorted({k[:3] for k in C}):
        n_ = C[k + ('n',)]
        res[' | '.join(k)] = dict(n=n_, right_with_training_record_pct=round(100 * C[k + ('right with the training record',)] / n_, 2),
                                  right_with_decoder_context_pct=round(100 * C[k + ('right with the decoder context',)] / n_, 2),
                                  score_differs_pct=round(100 * C[k + ('score differs by more than 0.05',)] / n_, 2))
    md_ = np.array(maxdiff_same)
    res['score difference where the members are the same'] = dict(n=len(md_), median=float(np.median(md_)), p99=float(np.quantile(md_, 0.99)), max=float(md_.max()),
                                                                  share_over_0_05=float((md_ > 0.05).mean()))
    json.dump(res, open(a_.out, 'w'), indent=1)
    for k, v in res.items(): print(k, v)


if __name__ == '__main__':
    main()
