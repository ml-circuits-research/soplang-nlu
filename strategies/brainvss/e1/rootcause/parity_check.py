"""brainVSS E1: the parity check between the training records and the reader (a standing test; README.md, "Parity check").

Every message's oracle moves are walked by prep.walk_records (the training records, exactly as prep.py writes them).
At every record the same state is handed to the reader's own code (decode.Reader.ctx, run, wire_kind, form, and the
legality functions of context.py), and the two are compared:
  inputs   every context field the model reads (model.resolve for the record vs decode.Reader.ctx on the state), per
           field and record kind; a field differs when its largest absolute difference exceeds --tol
  scores   the output the decision uses: key log-probabilities (PLACE, CHILD, CLAIM, ALT), the close gate (CLOSE,
           ALTCLOSE), the open gate over its legal options (OPEN, ALTOPEN), the gather gate, the reopen / point gates and
           choices, the close atoms (FORM); differs above --score-tol
  legality the open options the training softmax uses vs the ones the reader allows; a close record where the reader
           does not ask the close gate, or the reader asking it where no record was written; an oracle move the reader
           cannot take (it would be unreachable)
Reachability (--reach): the share of labels whose whole oracle path the reader can replay under its rules, for the
reader without reopen/point/end open, with them (v5), and with --parity2's end-of-message rules (v6); what blocks the
rest, by reason.

  python parity_check.py <run dir> <records prefix> <labels.jsonl> <out.json> [--limit N] [--rp] [--mwire] [--parity2]
                         [--reader-parity2] [--reach] [--fail]
The records prefix must have been written from <labels.jsonl> with the same flags (prep.py --live [--rp --mwire --parity2]);
--fail exits 1 on any difference (the fast test in tests/brainvss-e1-parity.test.mjs).
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import sys, os, json, argparse, collections
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np, torch
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'
sys.path.insert(0, ROOT + '/strategies/rvss/model'); sys.path.insert(0, ROOT + '/strategies/brainvss/e1')
import importlib.util
import train as T
_sp = importlib.util.spec_from_file_location('e1decode', ROOT + '/strategies/brainvss/e1/decode.py'); Dc = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(Dc)
from model import E1, Data, word_stars, gap_stars, dist_lookup, G_REOPEN, G_RCHOICE, G_POINT, G_PCHOICE, REFT
import prep as P
from context import close_gate, end_asks_open, open_legal, can_close, closable, gather_cands, dup_single, set_valid
from core import State

WKEY = {'head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse'}   # model.wkey
GATEKINDS = {'CLOSE', 'OPEN', 'ALTCLOSE', 'ALTOPEN', 'REOPEN', 'POINT', 'POINTC'}
FLAGS = {'gate', 'coordrec', 'isgather'}       # which gate parts a record's context switches on


def reachable(o, rp, end_open, parity2):
    """None when the reader's rules (decode.py, with or without reopen/point, the end open and --parity2) let it take
    every oracle move of the label; else the first move it cannot take, as a reason"""
    S = State(o['words'], o['gaps']); n = S.n; nopen = 0; last_reopen = False; phase = 'C'; moves = o['moves']
    KI = {k: i for i, k in enumerate(P.KEYS)}
    i = 0
    while i < len(moves):
        m = moves[i]; op = m['op']; E = S.top(); h = E.h; at_end = S.p >= n
        if op == 'close':
            cg = close_gate(S, nopen, parity2)
            if cg is None: return 'close: the reader cannot close here (%s, %s)' % (S.node(h).t if h != 'M' else 'M', 'empty or holds stars aside' if not closable(S) else
                                                                                      'a single-valued key holds two stars' if parity2 and dup_single(S, h) else 'can_close')
            nd = S.node(h); t = nd.t
            if t == 'clause':
                f = dict((k, v) for k, v in m['atoms']).get('form', 'declarative'); verb = any(k == 'verb' for _, k in nd.words)
                if (f == 'fragment') == verb: return 'close: clause form %s %s a verb' % (f, 'with' if verb else 'without')
            if E.at not in ('held',) and E.at not in P.KEYS: return 'close: key %s' % E.at
            below = S.stack[-2].h
            if E.at != 'held':
                bt = S.node(below).t
                if E.at not in P.DOM[bt]: return 'close: key %s not in the domain of %s' % (E.at, bt)
                if below != 'M' and not parity2 and E.at in Dc.SINGLE_REF and E.at in {S.nodes[c].key for c in S.node(below).children}: return 'close: second %s' % E.at
                if t not in REFT.get(E.at, ()): return 'close: a %s at %s' % (t, E.at)
            S.apply(m); i += 1; phase = 'C'; continue
        if phase == 'C':
            cg = close_gate(S, nopen, parity2)
            if cg == 'forced': return 'after the last word: %s where the reader forces a close' % op
            if at_end and cg is None and not end_asks_open(S, nopen, end_open): return 'after the last word: %s where the reader ends' % op
            phase = 'O'
        if op in ('open', 'coord'):
            lab = P.OPEN_LAB.index(m['t']) if op == 'open' else 4
            lg = open_legal(S, nopen, rp, (not last_reopen) and bool(P.reopen_cands(S)), parity2)
            if not lg[lab]: return 'open %s not allowed (%s, %s, %d opens before the word)' % (P.OPEN_LAB[lab], 'after the last word' if at_end else 'in the text', S.node(h).t if h != 'M' else 'M', nopen)
            if op == 'coord':
                cands = gather_cands(S)
                if any(g not in cands for g in m['gather']): return 'coord: gathers from a deeper entry'
            S.apply(m); i += 1; nopen += 1; last_reopen = False
            j = i
            while j < len(moves) and moves[j]['op'] == 'claim':
                k = moves[j]['key']; nt = S.node(S.top().h).t; ct = S.nodes[moves[j]['item']].t
                if k not in P.DOM[nt]: return 'claim: key %s not in the domain of %s' % (k, nt)
                if ct not in REFT.get(k, ()): return 'claim: a %s at %s' % (ct, k)
                S.apply(moves[j]); j += 1
            if j < len(moves) and moves[j]['op'] == 'point':
                pm = moves[j]
                if not rp: return 'point (the reader has no point move)'
                if pm['key'] not in P.POINT_KEYS: return 'point: key %s' % pm['key']
                if pm['target'] not in P.point_cands(S, pm['key']): return 'point: target not a candidate'
                S.apply(pm); j += 1
            i = j; phase = 'C'; continue
        if op == 'reopen':
            if not rp: return 'reopen (the reader has no reopen move)'
            lg = open_legal(S, nopen, rp, (not last_reopen) and bool(P.reopen_cands(S)), parity2)
            if not lg[5]: return 'reopen not allowed here'
            if m['chain'][-1] not in P.reopen_cands(S): return 'reopen: target not a candidate'
            S.apply(m); i += 1; nopen += 1; last_reopen = True; phase = 'O'; continue
        if op == 'point': return 'point not right after an open' if rp else 'point (the reader has no point move)'
        if op == 'claim': return 'claim not right after an open'
        if op == 'place':
            if at_end: return 'place after the last word'
            lg = open_legal(S, nopen, rp, (not last_reopen) and bool(P.reopen_cands(S)), parity2)
            if not lg[0]: return 'place where the open gate cannot say none (%s)' % ('message level' if h == 'M' else S.node(h).t)
            k = m['key']; t = S.node(h).t
            if k not in P.DOM[t] or k not in WKEY: return 'place: key %s %s' % (k, 'not a word key' if k not in WKEY else 'not in the domain of ' + t)
            if k in Dc.SINGLE_WORD:
                nd = S.node(h); have = [q for q, kk in nd.words if kk == k]
                if have and not (have[-1] == S.p - 1 and nd.words[-1][0] == S.p - 1): return 'place: a second %s' % k
            S.apply(m); i += 1; nopen = 0; last_reopen = False; phase = 'C'; continue
        return 'move %s' % op
    if not S.done(): return 'not done'
    if S.top().h == 'M' and end_asks_open(S, nopen, end_open):
        lg = open_legal(S, nopen, rp, False, parity2)
        if not lg[0]: return 'the end: the reader cannot end here'
    return None


def skey(s):
    return (s[0], int(s[1])) if s[0] == 'w' else (s[0], s[1])


def forced_replay(R, o, post):
    """the label read through the reader's own loop (decode.step_word with Reader.oracle): every decision the loop takes
    on the label's path, as {(moves applied, wire, star): [(reader kind, rank, ctx, key log-probs, gates)]}, whether the
    loop reaches the label's whole reading, and where it leaves the label first"""
    R.prepare(o['words'], o['gaps'], post.get('\u0001'.join(o['words'])))
    R.oracle = o['moves']; R.onorm = R.norm_moves(o['moves']); bl = R.branch_lim; R.branch_lim = 1e9
    seen = {}; keep = []; best = [0]
    ctx0, run0, ok0 = R.ctx, R.run, R.oracle_ok
    def ctx(H, h, s, kind, rank=0):
        c = ctx0(H, h, s, kind, rank); keep.append(c)
        seen[id(c)] = ((len(H.moves), h, skey(s)), kind, rank); return c
    def run(cs):
        lp, g = run0(cs)
        for j, c in enumerate(cs):
            if id(c) in seen:
                key, kind, rank = seen.pop(id(c)); loop.setdefault(key, []).append((kind, rank, c, lp[j], g[j]))
        return lp, g
    def okf(H):
        r = ok0(H)
        if r: best[0] = max(best[0], len(H.moves))
        return r
    loop = {}
    R.ctx, R.run, R.oracle_ok = ctx, run, okf
    try:
        H = Dc.Hyp(); H.S = State(o['words'], o['gaps']); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0.0; H.nopen = 0; H.done = False; H.raw = 0.0; H.klp = {}; H.reop = set()
        beam = [H]
        for _ in range(R.n + 1):
            nxt = []
            for B in beam:
                if B.done: nxt.append(B); continue
                nxt += R.step_word(B, 1000)
            if not nxt: break
            u = {}
            for B in nxt: u.setdefault((B.done, tuple(R.norm_moves(B.moves))), B)
            beam = list(u.values())[:50]
            if all(B.done for B in beam): break
        whole = [B for B in beam if B.done and B.S.done() and R.norm_moves(B.moves) == R.onorm and
                 all(B.moves[i].get('at') == o['moves'][i].get('at') for i in range(len(o['moves'])) if o['moves'][i]['op'] in ('open', 'coord'))]
        err = None
    except Exception as e:
        whole = []; err = type(e).__name__ + ': ' + str(e)[:80]
    finally:
        R.ctx, R.run, R.oracle_ok = ctx0, run0, ok0; R.oracle = None; R.branch_lim = bl
    if whole: return True, None, loop
    k = best[0]
    if err: why = 'exception ' + err
    elif k >= len(o['moves']): why = 'the end (all moves taken; the reading does not finish or a key written at close differs)'
    else:
        mv = o['moves'][k]; S = State(o['words'], o['gaps'])
        for m_ in o['moves'][:k]: S.apply(m_)
        top = S.node(S.top().h).t if S.top().h != 'M' else 'M'
        why = '%s %s on top of %s%s' % (mv['op'], mv.get('t', mv.get('key', '')), top, ' (after the last word)' if S.p >= S.n else '')
    return False, why, loop


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('run'); ap.add_argument('records'); ap.add_argument('labels'); ap.add_argument('out')
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--rp', action='store_true'); ap.add_argument('--mwire', action='store_true')
    ap.add_argument('--parity2', action='store_true', help='the records were written with prep.py --parity2')
    ap.add_argument('--reader-parity2', action='store_true', help='the reader runs with decode.py --parity2 (default: as the records)')
    ap.add_argument('--end-open', action='store_true', help='the reader runs with decode.py --end-open (on with --parity2)')
    ap.add_argument('--tol', type=float, default=1e-3); ap.add_argument('--score-tol', type=float, default=0.05)
    ap.add_argument('--text', default=None, help='check only this message (debugging)')
    ap.add_argument('--shard', default='0/1', help='i/k: every k-th message from the i-th (several processes; merge with rootcause/parity_merge.py)')
    ap.add_argument('--reach', action='store_true'); ap.add_argument('--fail', action='store_true')
    ap.add_argument('--valid-rules', type=int, default=0, help='job C (context.VALID): the rules against invalid circuits, on both sides (the records must be written with prep.py --valid-rules too)')
    ap.add_argument('--held-conjuncts', action='store_true', help='the records were written with prep.py --held-conjuncts: the labels\' moves are rewritten '
                    'the same way (prep.held_conjuncts) before both sides use them')
    ap.add_argument('--fast', action='store_true', help='SPEED.md: the records\' side computed with train.py --fast-real --fast-votes (the reader reads as decode.py)')
    ap.add_argument('--forced', action='store_true', help='also read every label through the reader\'s own loop (decode.step_word, forced to the label): '
                    'the label must be among the options the loop generates, and the context and scores the loop builds must equal the record\'s')
    ap.add_argument('--free', type=int, default=0, help='also read this many messages freely (greedy) and count the silent cuts: the 200-step guard, '
                    'exceptions, readings that do not finish')
    ap.add_argument('--stations', default=LOCAL_DATA + '/rvss/model/stations.jsonl,' + LOCAL_DATA + '/rvss/model/stations-fresh-f.jsonl')
    a_ = ap.parse_args(); set_valid(a_.valid_rules)
    torch.set_num_threads(2)
    rpar = a_.parity2 or a_.reader_parity2
    labels = {}
    for l in open(a_.labels):
        o = json.loads(l)
        if a_.held_conjuncts: o['moves'] = P.held_conjuncts(o['moves'])[0]
        labels.setdefault(o['text'], o)
    res = {}
    if a_.reach:
        Rc = collections.Counter(); why = {k: collections.Counter() for k in ('no rp', 'v5', 'v6')}
        for o in labels.values():
            for k, (rp, eo, p2) in {'no rp': (False, False, False), 'v5': (True, True, False), 'v6': (True, True, True)}.items():
                r = reachable(o, rp, eo, p2)
                Rc[k] += r is None
                if r is not None: why[k][r] += 1
        res['reachability'] = {k: dict(labels=len(labels), reachable=Rc[k], pct=round(100 * Rc[k] / len(labels), 2),
                                       blocked_by=dict(why[k].most_common())) for k in why}
        print(json.dumps(res['reachability'], indent=1)[:3000], flush=True)
    ck = torch.load(a_.run + '/model.pt', map_location='cpu', weights_only=False); a = ck['args']
    if a.get('lex_rows') or a.get('kind_rows'):     # --lex, --kind-lex: the records read in the model's vocabulary (its rows are by vocabulary index), extended as train.py does
        vocab = {w: i for i, w in enumerate(ck['words'])}; gvoc = {g: i for i, g in enumerate(ck['gaps'])}
        for w in json.load(open(a_.records + '.vocab.json')): vocab.setdefault(w, len(vocab))
        for g in json.load(open(a_.records + '.gaps.json')): gvoc.setdefault(g, len(gvoc))
        EV = Data(a_.records, vocab, gvoc); W = torch.as_tensor(word_stars(list(vocab), a['D'])); G = torch.as_tensor(gap_stars(list(gvoc), a['D']))
        EV.vocab = list(vocab); EV.gvocab = list(gvoc)
    else: EV = Data(a_.records); W = torch.as_tensor(word_stars(EV.vocab, a['D'])); G = torch.as_tensor(gap_stars(EV.gvocab, a['D']))
    m = E1(a['D'], W, G, M=a['M'], beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False), stack=a.get('stack', False), coord=a.get('coord', False),
           gm=a.get('gm', 0), pairlin=a.get('pairlin', False), rp=a.get('rp', False), starread=a.get('starread', 0),
                    starread_lin=a.get('starread_lin', False), look_lex=a.get('look_lex', False),
           C=a.get('C', 64), C2=a.get('C2', 64), CK=a.get('CK', 64), lex_rows=a.get('lex_rows', 0), kind_rows=a.get('kind_rows', 0), no_stations=a.get('no_stations', False),
           dist_dim=a.get('dist_dim', 64) if a.get('dist_stars') else 0, dist_scale=a.get('dist_scale', 2.0),
                    msg_star=a.get('msg_star', False), msg_decay=a.get('msg_star_decay', 0.8), msg_max=a.get('msg_star_max', 0),
                    kind_attn=a.get('kind_attn', 0), kind_attn_dk=a.get('kind_attn_dk', 16), kind_attn_passes=a.get('kind_attn_passes', 1),
                    ctx_roles=a.get('ctx_roles', 0))
    if a.get('ctx_roles', 0) and EV.crole is None:     # --ctx-role: the records need their channel, made by the model's own tagger (tagger.py annotate --reader)
        raise SystemExit('ctx-role model: the records have no channel (%s.ctxrole.npy)' % a_.records)
    sd_ = {k: v for k, v in ck['state'].items() if k not in ('W', 'G', 'DV')}
    if a.get('dist_stars'): m.DV = torch.as_tensor(dist_lookup(list(EV.vocab), ck['dist']))     # --dist-stars: by the records' vocabulary
    if 'lexrow' in sd_:       # --lex: the extended vocabulary's new words have no row
        lr_ = torch.full((W.shape[0],), a['lex_rows'], dtype=torch.long); lr_[:len(sd_['lexrow'])] = sd_['lexrow']; sd_['lexrow'] = lr_
    if 'kindrow' in sd_:      # --kind-lex: the same for the kind table's rows
        kr_ = torch.full((W.shape[0],), a['kind_rows'], dtype=torch.long); kr_[:len(sd_['kindrow'])] = sd_['kindrow']; sd_['kindrow'] = kr_
    m.load_state_dict(sd_, strict=False); m.eval()
    R = Dc.Reader(a_.run); R.branch_lim = 3; R.parity2 = rpar; R.end_open = a_.end_open or rpar
    set_valid(a_.valid_rules)
    if a_.fast:         # SPEED.md: the exact speed-ups on the records' side (training's code); the reader reads as decode.py does
        from model import GateMem
        for mm in (m,):
            mm.fast_real = mm.fast_votes = True
            for x in mm.modules():
                if isinstance(x, GateMem): x.fast = True
    post = {}
    for f in a_.stations.split(','):
        for l in open(f):
            o = json.loads(l); post[o['key']] = o['post']
    texts = json.load(open(a_.records + '.texts.json'))
    order = list(range(len(texts)))
    if a_.limit: order = order[:a_.limit]
    if a_.text: order = [i for i in range(len(texts)) if texts[i] == a_.text]
    si, sk = map(int, a_.shard.split('/')); order = order[si::sk]
    FD = collections.Counter(); FN = collections.Counter(); SD = collections.Counter(); SN = collections.Counter(); LG = collections.Counter()
    fmax = collections.defaultdict(float); smax = collections.defaultdict(float); ex = collections.defaultdict(list)
    done = 0
    FR = collections.Counter(); FB = collections.Counter(); LF = collections.Counter()
    for mi in order:
        o = labels[texts[mi]]
        with torch.no_grad():
            b = EV.batch(np.array([mi]), 'cpu'); out = T.forward(m, b, want_cos=False)
        rec = b['rec']; c = out['c']
        R.prepare(o['words'], o['gaps'], post.get('\u0001'.join(o['words'])))
        H = Dc.Hyp(); H.S = State(o['words'], o['gaps']); H.moves = []; H.openidx = {}; H.kind = {}; H.logp = 0; H.nopen = 0; H.done = False; H.raw = 0; H.klp = {}; H.reop = set()
        st = dict(nopen=0, last_reopen=False, pend=None, last_op=None, S0=None, k=0)
        recstate = {}       # record index -> (moves applied, wire, star) on the walk's own state (None: a hypothetical state)
        items = []          # (record index, kind, decoder ctx or None, extra)
        def ctest_close(had_record):
            p_ = st['pend']
            if p_ is None: return
            S_, cg, op_ = p_
            if cg == 'gate' and not had_record: LG[('the reader asks the close gate, no record', 'after the last word' if S_ else 'in the text')] += 1
            if cg != 'gate' and had_record: LG[('a close record where the reader does not ask the gate (%s)' % (cg or 'cannot close'), 'after the last word' if S_ else 'in the text')] += 1
            st['pend'] = None
        def spy(ev, *x):
            if ev == 'apply':
                mv, S = x
                if st['S0'] is None: st['S0'] = S
                if S is st['S0']: st['k'] += 1
                ctest_close(False) if st['pend'] is not None else None
                if mv['op'] == 'close':
                    H.S = S; H.kind[S.top().h] = R.wire_kind(H, S.top().h)
                if mv['op'] in ('open', 'coord', 'reopen'): st['nopen'] += 1
                elif mv['op'] == 'place': st['nopen'] = 0
                st['last_reopen'] = mv['op'] == 'reopen'
                return
            if ev == 'ctest':
                op_, S, nopen = x
                if st['pend'] is not None: ctest_close(False)
                cg = close_gate(S, st['nopen'], rpar)
                st['pend'] = (S.p >= S.n, cg, op_)
                if op_ == 'close' and cg is None: LG[('oracle move impossible: close where the reader cannot close', '-')] += 1
                if op_ != 'close' and cg == 'forced': LG[('oracle move impossible: %s where the reader forces a close' % op_, 'after the last word')] += 1
                return
            idx, kind, h, s, rank, S, nopen = x
            recstate[idx] = (st['k'], h, skey(s)) if (S is st['S0'] or st['S0'] is None) else None
            if nopen != st['nopen']: LG[('the walk\'s count of opens differs from the reader\'s', kind)] += 1
            H.S = S
            if kind == 'CLOSE' and st['pend'] is not None: ctest_close(True)
            elif kind == 'CLOSE': LG[('a close record without a close test', '-')] += 1
            if kind == 'ALTCLOSE':
                cg = close_gate(S, st['nopen'], rpar)
                if cg != 'gate': LG[('an ALTCLOSE record where the reader does not ask the gate', '-')] += 1
            extra = {}
            if kind in ('OPEN', 'ALTOPEN'):
                extra['legal'] = open_legal(S, st['nopen'], m.rp, (not st['last_reopen']) and bool(P.reopen_cands(S)), rpar)
                if kind == 'OPEN' and S.p >= S.n and S.top().h == 'M' and st['pend'] is None and not end_asks_open(S, st['nopen'], R.end_open) and not S.top().held:
                    LG[('an open record at the end where the reader ends without asking', '-')] += 1
            if kind == 'CONJ': items.append((idx, kind, None, extra)); return
            if kind == 'FORM':
                nd = S.node(h); t = nd.t; mem = R.members(H, h); piY = R.wire_kind(H, h, mem)[0]
                emp = m.dom[P.XT.index(t)].clone()
                for x_ in mem: emp[Dc.KI[x_[2]]] = False
                op = S.opener(nd); cur = min(S.p, R.n)
                with torch.no_grad():
                    lf = m.form(piY[None], R.pi[cur][None], R.pi[op][None], m.dom[P.XT.index(t)][None] & emp[None], torch.tensor([P.XT.index(t)]), torch.tensor([P.holder_code(S, S.stack[-2].h)]))[0]
                items.append((idx, kind, None, dict(form=lf))); return
            dk = 'PLACE' if kind in ('CLOSE', 'OPEN', 'ALT', 'ALTCLOSE', 'ALTOPEN') else kind
            if kind == 'CHILD': H.kind[s[1]] = R.wire_kind(H, s[1])        # the reader compiles the closing wire's kind first (do_close)
            items.append((idx, kind, R.ctx(H, h, s, dk, rank=rank), extra))
        wires, rows, wid, rowof, items_of = P.final_tree(o)
        Rr, *_ = P.walk_records(o, wid, rowof, items_of, True, dict(wires=wires, rows=rows), a_.rp, a_.mwire, a_.parity2, spy=spy)
        if st['pend'] is not None: ctest_close(False)
        # the end: does the reader ask the open gate at the message level where no record was written?
        if len(Rr) != len(rec): LG[('record count differs from the records file (re-write the records with these flags)', '-')] += 1; continue
        cx = [(i, k, cc, e) for i, k, cc, e in items if cc is not None]
        lp, gates = R.run([cc for _, _, cc, _ in cx]) if cx else (None, None)
        lsm = torch.log_softmax(out['logits'], -1)
        fidx = {int(f): j for j, f in enumerate(out['form_idx'].tolist())}
        for j, (i, kind, cc, e) in enumerate(cx):
            for f, v in cc.items():
                if f not in c or (f in FLAGS and kind not in GATEKINDS and kind != 'GATHER'): continue
                tv = c[f][i]; dv = v if torch.is_tensor(v) else torch.tensor(v)
                if tv.dtype == torch.bool or dv.dtype == torch.bool: d = float((tv.bool() != dv.bool()).any())
                else: d = float((tv.to(torch.complex64) - dv.to(torch.complex64)).abs().max())
                FN[(f, kind)] += 1
                if d > a_.tol:
                    FD[(f, kind)] += 1; fmax[(f, kind)] = max(fmax[(f, kind)], d)
                    if len(ex[(f, kind)]) < 4: ex[(f, kind)].append(dict(text=o['text'][:120], p=int(H.S.p), record=i, diff=round(d, 4)))
            # the score the decision uses
            if kind in ('PLACE', 'CHILD', 'CLAIM', 'ALT'):
                al = c['allowed'][i]; d = float((lsm[i] - lp[j]).abs().masked_fill(~al, 0).max()) if al.any() else 0.0
            elif kind in ('CLOSE', 'ALTCLOSE'): d = abs(float(out['gates'][i, 0]) - float(gates[j, 0]))
            elif kind in ('OPEN', 'ALTOPEN'):
                dvo = gates[j, 1:6]
                if m.rp: dvo = torch.cat([dvo, gates[j, G_REOPEN:G_REOPEN + 1]])
                lg = torch.tensor(e['legal']); tro = out['open'][i]; trl = tro > -1e8
                lab_ = int(rec[i, P.C_LAB]); gold_added = lg.clone()
                if 0 <= lab_ < len(lg): gold_added[lab_] = True      # prep adds an impossible oracle option to the mask (counted below as impossible)
                if not torch.equal(trl, lg) and not (kind == 'OPEN' and rpar and torch.equal(trl, gold_added)):
                    LG[('open options differ: training softmax vs reader', 'after the last word' if int(rec[i, P.C_CUR]) >= len(o['words']) else 'in the text')] += 1
                    if len(ex[('open options', kind)]) < 6: ex[('open options', kind)].append(dict(text=o['text'][:120], train=trl.int().tolist(), reader=lg.int().tolist(), label=int(rec[i, P.C_LAB])))
                rawt = out['gates'][i, 1:6]
                if m.rp: rawt = torch.cat([rawt, out['gates'][i, G_REOPEN:G_REOPEN + 1]])
                d = float((rawt - dvo).abs().masked_fill(~lg, 0).max())
                lab = int(rec[i, P.C_LAB])
                if kind == 'OPEN' and 0 <= lab < len(lg) and not e['legal'][lab]: LG[('oracle move impossible: open option not allowed by the reader', P.OPEN_LAB[lab] if lab < 5 else 'reopen')] += 1
            elif kind == 'GATHER': d = abs(float(out['gates'][i, 6]) - float(gates[j, 6]))
            elif kind == 'REOPEN': d = abs(float(out['gates'][i, G_RCHOICE]) - float(gates[j, G_RCHOICE]))
            elif kind == 'POINT': d = float((out['gates'][i, G_POINT:G_POINT + 4] - gates[j, G_POINT:G_POINT + 4]).abs().max())
            elif kind == 'POINTC': d = abs(float(out['gates'][i, G_PCHOICE]) - float(gates[j, G_PCHOICE]))
            else: continue
            SN[kind] += 1; smax[kind] = max(smax[kind], d)
            if d > a_.score_tol:
                SD[kind] += 1
                if len(ex[('score', kind)]) < 4: ex[('score', kind)].append(dict(text=o['text'][:120], record=i, diff=round(d, 4)))
        for i, kind, cc, e in items:
            if kind == 'FORM':
                tf = out['form'][fidx[i]]; ok = tf > -1e8
                d = float((torch.log_softmax(tf, -1) - torch.log_softmax(e['form'], -1)).abs().masked_fill(~ok, 0).max())
                SN['FORM'] += 1; smax['FORM'] = max(smax['FORM'], d)
                if d > a_.score_tol: SD['FORM'] += 1
        if a_.forced:
            okr, why, loop = forced_replay(R, o, post)
            FR['labels'] += 1; FR['replayed by the loop'] += okr
            if not okr: FB[why] += 1
            rr = reachable(o, m.rp, R.end_open, rpar)
            if (rr is None) != okr:
                FR['disagreements with reachable()'] += 1
                if len(ex['forced vs reachable']) < 8: ex['forced vs reachable'].append(dict(text=o['text'][:120], loop=why, reachable=rr))
            for i in range(len(rec)):
                kind = P.KINDS[int(rec[i, P.C_KIND])]
                if kind in ('ALT', 'ALTCLOSE', 'ALTOPEN', 'CONJ', 'FORM') or recstate.get(i) is None: continue
                want = ('PLACE' if kind in ('CLOSE', 'OPEN') else kind, int(rec[i, P.C_RANK]))
                cand = loop.get(recstate[i], [])
                if not cand:
                    FR['records the loop does not reach (label left earlier)' if not okr else 'records with no loop decision on their state'] += 1
                    if okr and len(ex['no loop decision']) < 6: ex['no loop decision'].append(dict(text=o['text'][:120], kind=kind, state=str(recstate[i])))
                    continue
                hit = [x for x in cand if (x[0], min(x[1], 7)) == want]
                if not hit:
                    FR['records whose loop decision has another kind or rank'] += 1
                    if len(ex['loop kind/rank']) < 6: ex['loop kind/rank'].append(dict(text=o['text'][:120], record=kind, loop=[(x[0], x[1]) for x in cand]))
                    continue
                FR['records matched to a loop decision'] += 1
                lk, lr, cc, lpr, gr = hit[0]
                for f, v in cc.items():
                    if f not in c or (f in FLAGS and kind not in GATEKINDS and kind != 'GATHER'): continue
                    tv = c[f][i]; dv = v if torch.is_tensor(v) else torch.tensor(v)
                    if tv.dtype == torch.bool or dv.dtype == torch.bool: d = float((tv.bool() != dv.bool()).any())
                    else: d = float((tv.to(torch.complex64) - dv.to(torch.complex64)).abs().max())
                    if d > a_.tol:
                        FR['loop: context fields that differ'] += 1; LF[(f, kind)] += 1
                if kind in ('PLACE', 'CHILD', 'CLAIM'):
                    al = c['allowed'][i]; d = float((lsm[i] - lpr).abs().masked_fill(~al, 0).max()) if al.any() else 0.0
                elif kind == 'CLOSE': d = abs(float(out['gates'][i, 0]) - float(gr[0]))
                elif kind == 'OPEN':
                    d = float((out['gates'][i, 1:6] - gr[1:6]).abs().max())
                    if m.rp: d = max(d, abs(float(out['gates'][i, G_REOPEN]) - float(gr[G_REOPEN])))
                elif kind == 'GATHER': d = abs(float(out['gates'][i, 6]) - float(gr[6]))
                elif kind == 'REOPEN': d = abs(float(out['gates'][i, G_RCHOICE]) - float(gr[G_RCHOICE]))
                elif kind == 'POINT': d = float((out['gates'][i, G_POINT:G_POINT + 4] - gr[G_POINT:G_POINT + 4]).abs().max())
                elif kind == 'POINTC': d = abs(float(out['gates'][i, G_PCHOICE]) - float(gr[G_PCHOICE]))
                else: d = 0.0
                FR['loop: max score difference x1000'] = max(FR['loop: max score difference x1000'], int(d * 1000))
                if d > a_.score_tol: FR['loop: scores that differ'] += 1
        done += 1
        if done % 200 == 0: print(done, len(order), 'fields', sum(FD.values()), 'scores', sum(SD.values()), 'legality', sum(LG.values()), flush=True)
    import subprocess
    git = lambda *x: subprocess.run(['git', '-C', ROOT] + list(x), capture_output=True, text=True).stdout.strip()
    res.update(commit=git('rev-parse', '--short', 'HEAD'), code_dirty=bool(git('status', '--short', '--untracked-files=no', 'strategies/brainvss/e1', 'strategies/rvss/model')),
               records_manifest=json.load(open(os.path.dirname(a_.records) + '/manifest.json')) if os.path.exists(os.path.dirname(a_.records) + '/manifest.json') else None)
    res.update(messages=done, records=a_.records, run=a_.run, reader_parity2=rpar, tol=a_.tol, score_tol=a_.score_tol,
               fields_differ={' | '.join(k): dict(n=FN[k], differ=v, max=round(fmax[k], 4)) for k, v in sorted(FD.items())},
               scores={k: dict(n=SN[k], differ=SD[k], max=round(smax[k], 4)) for k in sorted(SN)},
               legality={' | '.join(k): v for k, v in sorted(LG.items())},
               total=dict(fields=sum(FD.values()), scores=sum(SD.values()), legality=sum(v for k, v in LG.items() if not k[0].startswith('oracle move impossible')),
                          oracle_moves_impossible=sum(v for k, v in LG.items() if k[0].startswith('oracle move impossible'))),
               examples={(' | '.join(k) if isinstance(k, tuple) else k): v for k, v in ex.items()})
    if a_.forced:
        res['forced'] = dict(FR, replayed_pct=round(100 * FR['replayed by the loop'] / max(FR['labels'], 1), 2), blocked_by=dict(FB.most_common()),
                             loop_fields_differ={' | '.join(k): v for k, v in LF.most_common()})
        res['total']['loop'] = FR['loop: context fields that differ'] + FR['loop: scores that differ'] + FR['records whose loop decision has another kind or rank'] + FR['records with no loop decision on their state']
    if a_.free:
        Fc = collections.Counter(); R.cuts.clear()
        for mi in order[:a_.free]:
            o = labels[texts[mi]]
            try:
                fin = R.read(o['words'], o['gaps'], post.get('\u0001'.join(o['words'])), 1)
                Fc['finished'] += 1
            except Exception as e: Fc['no finished reading (' + type(e).__name__ + ': ' + str(e)[:40] + ')'] += 1
        res['free'] = dict(Fc, messages=min(a_.free, len(order)), **{'cuts: ' + k: v for k, v in R.cuts.items()})
    json.dump(res, open(a_.out, 'w'), indent=1)
    print(json.dumps({k: res[k] for k in ('messages', 'fields_differ', 'scores', 'legality', 'total', 'forced', 'free') if k in res}, indent=1))
    if a_.fail and (res['total']['fields'] or res['total']['scores'] or res['total']['legality'] or res['total'].get('loop', 0)): sys.exit(1)


if __name__ == '__main__':
    main()
