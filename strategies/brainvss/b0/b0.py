"""brainVSS B0: the representation of long texts, nothing learned (DESIGN section 4 and milestone B0).

Every labelled message is compiled bottom-up into its wire stars (one constellation per wire, as rVSS M1):
  word term of wire X:   R_key (x) T_word (x) Z^(p - a_X) (x) f(w_p)
  child / pointer term:  R_key (x) T_type(Y) (x) Z^(a_Y - a_X) (x) c(Y);   ambiguity: R_att (x) V_amb
  c(X) = rho(phase(C_X));  atlas item I(Y) = T_type(Y) (x) Z^(a_Y) (x) c(Y)
A text (one message, or consecutive messages of one file concatenated, positions running on) gets above its top wires
  blocks (k_b = 8, 16, 32): consecutive top-wire stars, at most k_b per block, each at R_top (x) T_type(Y) (x) Z^(a_Y - a_B)
  (x) c(Y); a block is condensed, c(B), and goes to the atlas as T_block:l (x) Z^(a_B) (x) c(B); blocks are gathered
  again into blocks of the next level while more than k_b remain; the remaining items make the text star
  (R_top (x) T (x) Z^(a) (x) star, condensed);
  control, no blocks: one text star over every top wire.
Read-back (as m1star, one 5 sigma threshold, sigma = 1/sqrt(2D)): from the text star, unbind each key of the node,
one cleanup over the node's candidates, every candidate above the threshold is a member; a found wire or block is
expanded from its atlas star and read in turn. Candidates (atlas items carry their origin, DESIGN 4): for a wire, the
words and wires of its own message; for a level-1 block, the wires inside its span; for a level-l block, the level
l-1 blocks inside its span; for the text star, the items of the top level (with no blocks: every wire of the text).
Exact = every wire, type, ambiguity mark, top link, reference and word placement as in the labels.

  python b0.py trees.json out.json [--workers 4] [--D 1024]
"""
import argparse, json, os, sys, time
for _v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ.setdefault(_v, '1')   # one thread per worker
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from stars import Space, WORD_KEYS, REF_KEYS

TH_SIGMA = 5.0
KBS = [None, 8, 16, 32]
UNITS = ['message', 'window-4', 'window-16', 'window-64', 'file']
S = None


def wire_stars(m):
    """the stars of one message's wires (relative positions: they do not depend on where the message stands in a text)"""
    W = m['wires']; st = [None] * len(W)
    def star(i, guard=0):
        if st[i] is not None: return st[i]
        if guard > 60: raise RecursionError
        w = W[i]; a = w['a']; C = np.zeros(S.D, np.complex64)
        for p, k in w['w']: C = C + S.R[k] * S.TW * S.Z(p - a) * S.f(m['words'][p])
        for k, c in w['c'] + w['p']: C = C + S.R[k] * S.T[W[c]['t']] * S.Z(W[c]['a'] - a) * star(c, guard + 1)
        if w['amb']: C = C + S.R['att'] * S.amb
        st[i] = S.condense(C)
        return st[i]
    for i in range(len(W)): star(i)
    return st


def read_text(msgs, stars, kb):
    """compile one text (messages with their wire stars) with blocks of kb (None: no blocks), read it back, compare"""
    D = S.D; th = TH_SIGMA / np.sqrt(2 * D)
    # the text: global wires, word positions running on
    gw = []          # (msg, type, anchor, star, children [(key, global)], own words [(global pos, key)], amb)
    words = []       # (global pos -> word vector, msg)
    off = 0; tops = []
    gold_edges, gold_words, gold_amb = set(), {}, set()
    for mi, (m, st) in enumerate(zip(msgs, stars)):
        base = len(gw)
        for p, w in enumerate(m['words']): words.append((S.TW * S.Z(off + p) * S.f(w), mi))
        for i, w in enumerate(m['wires']):
            gw.append((mi, w['t'], w['a'] + off, st[i]))
            if w['amb']: gold_amb.add(base + i)
            for k, c in w['c'] + w['p']: gold_edges.add((base + i, k, base + c))
            for p, k in w['w']: gold_words[off + p] = (base + i, k)
        for t in m['top']: tops.append(base + t); gold_edges.add(('M', 'top', base + t))
        off += m['n']
    nW = len(gw)
    span_end = {}     # a wire's last position inside its message is not needed: wires read within their message
    # blocks
    items = sorted([('w', t, gw[t][2]) for t in tops], key=lambda x: x[2])
    blocks = []       # (level, anchor, end, star, members [(kind, id)])
    level = 0
    def ivec(it):     # the star an item puts in its holder, with its type
        kind, j, a = it
        if kind == 'w': return S.T[gw[j][1]], gw[j][3]
        return S.Tblock(blocks[j][0]), blocks[j][3]
    def iend(it):
        kind, j, a = it
        return a if kind == 'w' else blocks[j][2]
    while kb is not None and len(items) > kb:
        level += 1; nxt = []
        for s in range(0, len(items), kb):
            grp = items[s:s + kb]; aB = min(it[2] for it in grp); eB = max(iend(it) for it in grp)
            C = np.zeros(D, np.complex64)
            for it in grp:
                T, v = ivec(it); C = C + S.R['top'] * T * S.Z(it[2] - aB) * v
            blocks.append((level, aB, eB, S.condense(C), grp)); nxt.append(('b', len(blocks) - 1, aB))
        items = nxt
    C = np.zeros(D, np.complex64)
    for it in items:
        T, v = ivec(it); C = C + S.R['top'] * T * S.Z(it[2]) * v
    text_star = S.condense(C)
    # atlas and candidates
    W_items = np.stack([S.T[g[1]] * S.Z(g[2]) * g[3] for g in gw]) if nW else np.zeros((0, D), np.complex64)
    B_items = np.stack([S.Tblock(b[0]) * S.Z(b[1]) * b[3] for b in blocks]) if blocks else np.zeros((0, D), np.complex64)
    Wvec = np.stack([w[0] for w in words])
    wmsg = np.array([w[1] for w in words]); gmsg = np.array([g[0] for g in gw]); ganc = np.array([g[2] for g in gw])
    banc = np.array([b[1] for b in blocks]); blev = np.array([b[0] for b in blocks])
    edges, amb, best_word, found_blocks = set(), set(), {}, set()
    seen = set()
    frontier = [('root', None)]
    steps = 0; limit = 4 * (nW + len(blocks)) + 16
    while frontier and steps < limit:
        kind, j = frontier.pop(); steps += 1
        if kind == 'root':
            C = S.expand(text_star); a = 0; keys = ['top']
            if level == 0: cw = np.arange(nW); cb = np.zeros(0, int)
            else: cw = np.zeros(0, int); cb = np.nonzero(blev == level)[0]
            cwd = np.zeros(0, int)
        elif kind == 'b':
            lv, a, e, st_, _ = blocks[j]; C = S.expand(st_); keys = ['top']
            if lv == 1: cw = np.nonzero((ganc >= a) & (ganc <= e))[0]; cb = np.zeros(0, int)
            else: cw = np.zeros(0, int); cb = np.nonzero((blev == lv - 1) & (banc >= a) & (banc <= e))[0]
            cwd = np.zeros(0, int)
        else:
            mi, t, a, st_ = gw[j]; C = S.expand(st_); t0 = t.split('.')[0]; keys = WORD_KEYS.get(t0, []) + REF_KEYS[t0]
            cw = np.nonzero(gmsg == mi)[0]; cb = np.zeros(0, int); cwd = np.nonzero(wmsg == mi)[0]
        cand = np.concatenate([Wvec[cwd], W_items[cw], B_items[cb]])
        if not len(cand): continue
        U = np.stack([C * np.conj(S.R[k]) for k in keys]) * S.Z(a)[None, :]
        sc = (U @ np.conj(cand).T).real / D
        nw, nwi = len(cwd), len(cw)
        holder = 'M' if kind in ('root', 'b') else j
        for ki, k in enumerate(keys):
            for x in np.nonzero(sc[ki] > th)[0]:
                if x < nw:
                    p = int(cwd[x])
                    if sc[ki, x] > best_word.get(p, (-9, None))[0]: best_word[p] = (sc[ki, x], (holder, k))
                elif x < nw + nwi:
                    y = int(cw[x - nw]); edges.add((holder, k, y))
                    if y not in seen:
                        seen.add(y); v = S.expand(gw[y][3])
                        if (np.vdot(S.R['att'] * S.amb, v)).real / D > th: amb.add(y)
                        frontier.append(('w', y))
                else:
                    b = int(cb[x - nw - nwi])
                    if b not in found_blocks: found_blocks.add(b); frontier.append(('b', b))
    dw = {p: v[1] for p, v in best_word.items()}
    wrong_words = sum(1 for p in gold_words if dw.get(p) != gold_words[p])
    extra, missing = len(edges - gold_edges), len(gold_edges - edges)
    why = 'ok'
    if extra: why = 'extra edge'
    elif missing: why = 'missing edge'
    elif wrong_words: why = 'word misplaced'
    elif amb != gold_amb: why = 'ambiguity'
    return dict(ok=int(why == 'ok'), why=why, tops=len(tops), words=off, wires=nW, blocks=len(blocks), levels=level,
                blocks_missing=len(blocks) - len(found_blocks), extra=extra, missing=missing, wrong_words=wrong_words)


def run_file(args):
    msgs, D = args
    global S
    if S is None or S.D != D: S = Space(D)
    stars = []
    for m in msgs:
        try: stars.append(wire_stars(m))
        except RecursionError: stars.append(None)
    keep = [i for i, s in enumerate(stars) if s is not None]
    msgs = [msgs[i] for i in keep]; stars = [stars[i] for i in keep]
    out = []
    texts = [('message', [i]) for i in range(len(msgs))]
    for unit, size in (('window-4', 4), ('window-16', 16), ('window-64', 64)):
        for s in range(0, len(msgs) - size + 1, size): texts.append((unit, list(range(s, s + size))))
    if len(msgs) > 64: texts.append(('file', list(range(len(msgs)))))
    for unit, ids in texts:
        mm = [msgs[i] for i in ids]; ss = [stars[i] for i in ids]
        for kb in KBS:
            ntop = sum(len(m['top']) for m in mm)
            if unit == 'message' and kb is not None and ntop <= kb:
                continue      # identical to the text star without blocks
            t0 = time.perf_counter(); r = read_text(mm, ss, kb); r['ms'] = (time.perf_counter() - t0) * 1000
            r['unit'] = unit; r['kb'] = kb; out.append(r)
    return out


def bucket(n):
    for b in (8, 16, 32, 48, 64, 128, 256, 512):
        if n <= b: return '<=%d' % b
    return '>512'


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('trees'); ap.add_argument('out')
    ap.add_argument('--workers', type=int, default=4); ap.add_argument('--D', type=int, default=1024)
    ap.add_argument('--files', type=int, default=0, help='only the first N files (a quick check)')
    a = ap.parse_args()
    data = json.load(open(a.trees))
    byfile = {}
    for m in data: byfile.setdefault(m['file'], []).append(m)
    if a.files: byfile = dict(list(byfile.items())[:a.files]); data = [m for ms in byfile.values() for m in ms]
    t0 = time.time()
    with Pool(a.workers) as pool:
        res = [r for part in pool.imap_unordered(run_file, [(ms, a.D) for ms in byfile.values()], chunksize=4) for r in part]
    # messages alone: a message with no more top wires than k_b reads the same with and without blocks
    nmsg = sum(1 for r in res if r['unit'] == 'message' and r['kb'] is None)
    msg_none = [r for r in res if r['unit'] == 'message' and r['kb'] is None]
    summary = {'D': a.D, 'theta_sigma': TH_SIGMA, 'messages': len(data), 'files': len(byfile), 'seconds': round(time.time() - t0, 1)}
    table = {}
    for unit in UNITS:
        for kb in KBS:
            if unit == 'message' and kb is not None:
                big = {id(r) for r in msg_none if r['tops'] > kb}
                rows = [r for r in msg_none if r['tops'] <= kb] + [r for r in res if r['unit'] == 'message' and r['kb'] == kb]
            else:
                rows = [r for r in res if r['unit'] == unit and r['kb'] == kb]
            if not rows: continue
            ent = {'texts': len(rows), 'exact': sum(r['ok'] for r in rows), 'share': round(100 * sum(r['ok'] for r in rows) / len(rows), 3),
                   'median words': int(np.median([r['words'] for r in rows])), 'median top wires': int(np.median([r['tops'] for r in rows])),
                   'max top wires': max(r['tops'] for r in rows), 'outcomes': {}, 'by top wires': {},
                   'blocks missing': sum(r['blocks_missing'] for r in rows), 'decode ms median': round(float(np.median([r['ms'] for r in rows])), 2)}
            for r in rows:
                ent['outcomes'][r['why']] = ent['outcomes'].get(r['why'], 0) + 1
                b = ent['by top wires'].setdefault(bucket(r['tops']), [0, 0]); b[0] += 1; b[1] += r['ok']
            ent['by top wires'] = {k: '%d/%d' % (v[1], v[0]) for k, v in sorted(ent['by top wires'].items(), key=lambda kv: int(kv[0].strip('<=>')))}
            table['%s kb=%s' % (unit, kb if kb else 'none')] = ent
    # all texts pooled by top-wire count, per k_b (the capacity curve)
    curve = {}
    for kb in KBS:
        c = {}
        for r in res:
            if r['kb'] != kb and not (kb is not None and r['unit'] == 'message' and r['kb'] is None and r['tops'] <= kb): continue
            b = c.setdefault(bucket(r['tops']), [0, 0]); b[0] += 1; b[1] += r['ok']
        curve['kb=%s' % (kb if kb else 'none')] = {k: '%d/%d (%.2f%%)' % (v[1], v[0], 100 * v[1] / v[0]) for k, v in sorted(c.items(), key=lambda kv: int(kv[0].strip('<=>')))}
    summary['table'] = table; summary['by top wires, all units'] = curve
    print(json.dumps(summary, indent=1))
    json.dump(summary, open(a.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
