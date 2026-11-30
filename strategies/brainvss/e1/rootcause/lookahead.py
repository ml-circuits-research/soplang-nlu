"""brainVSS E1: where the word keys and the close atoms lose to rVSS, and whether the next words' kinds would fix them
(PLATEAU.md, section "Word keys and close atoms: the lookahead"). Frozen checkpoints, teacher forcing, CPU only; the v6
training records are memory-mapped (plateau.MapData).

  dump <run> <out.npz> --set dev|train [--n N] [--bs 16]
        every PLACE and FORM record of the set, read by the frozen model of <run>:
        PLACE: gold key, the key logits (NK, illegal keys at -1e9), the wire type, the word's position p and, for the words
               p-1, p, p+1, p+2, the kind posterior pi (64, float16; zeros where there is no word) and a flag "is </s>" (the
               pseudo-word after the last word), the gap (punctuation) after p
        FORM:  gold form, the form logits (7), the wire type, the close position c (the next word, or </s>), and the kind
               posteriors of: the word before the close c-1, the wire's first word, the wire's last word member, c+1; the
               gap before c (the punctuation after the wire); the wire's opener kind as form() gets it
  table <dev.npz> [<train.npz>]   job 1: PLACE errors by (gold, predicted, wire type), split by the next word's top kind
                                  (or end) and p+2's; FORM errors by wire type, (gold, predicted), next word / end;
                                  with a training dump: how far a lookup (word kind, next kind, wire type) -> majority
                                  gold key decides the errors
  probe-place <train.npz> <dev.npz>   job 2a: zero-start corrections of the key logits fitted on the training dump
  probe-form <train.npz> <dev.npz>    job 2b: zero-start corrections of the form logits
CPU only (CUDA_VISIBLE_DEVICES="")."""
import argparse, json, os, sys
os.environ['CUDA_VISIBLE_DEVICES'] = ''
import numpy as np, torch, torch.nn as nn
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
import train as T
from plateau import MapData, build, TRAIN
from prep import K, KEYS, XT, FORMS, C_KIND, C_LAB, C_CUR, C_XT, C_STOK, C_X, C_SWIRE, C_OPEN

NK = len(KEYS)


def dump(a):
    D = MapData(TRAIN)
    if a.set == 'dev': ms = np.nonzero(D.msgs[:, 8] == 1)[0]
    else: ms = np.sort(np.random.default_rng(20261130).permutation(np.nonzero(D.msgs[:, 8] == 0)[0])[:a.n])
    if a.set == 'dev' and a.n: ms = ms[:a.n]
    model = build(a.run, D)
    P = {k: [] for k in ('lab', 'logits', 'xt', 'msg', 'p', 'pi', 'end', 'gap', 'w')}
    F = {k: [] for k in ('lab', 'logits', 'xt', 'msg', 'c', 'pi', 'end', 'gap', 'popen', 'w')}
    with torch.no_grad():
        for s in range(0, len(ms), a.bs):
            bm = np.sort(ms[s:s + a.bs])
            b = D.batch(bm, 'cpu', evals=False)
            out = T.forward(model, b, want_cos=False)
            pi = out['pi']; nt = len(pi); left, right = b['left'], b['right']
            rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]; msg = torch.as_tensor(bm)[b['rmsg']]
            isend = right == 0                               # the token is </s>
            def at(t, ok):                                   # pi of token t where ok, else zeros
                t = t.clamp(0, nt - 1); return (pi[t] * ok[:, None]).half()
            # PLACE (words)
            pr = torch.nonzero((kind == K['PLACE']) & (lab >= 0))[:, 0]
            p = rec[pr, C_STOK]; assert (p >= 0).all()
            okm1 = left[p] >= 1; ok1 = right[p] >= 1; ok2 = right[p] >= 2
            P['pi'].append(torch.stack([at(p - 1, okm1), at(p, torch.ones_like(ok1)), at(p + 1, ok1), at(p + 2, ok2)], 1))
            P['end'].append(torch.stack([~ok1 | isend[(p + 1).clamp(max=nt - 1)], ~ok2 | isend[(p + 2).clamp(max=nt - 1)]], 1))
            P['lab'].append(lab[pr]); P['logits'].append(out['logits'][pr]); P['xt'].append(rec[pr, C_XT]); P['msg'].append(msg[pr])
            P['p'].append(left[p]); P['gap'].append(b['ga'][p])
            wid = b['wid']; P['w'].append(torch.stack([torch.where(o, wid[t.clamp(0, nt - 1)], -1) for t, o in ((p - 1, okm1), (p, torch.ones_like(ok1)), (p + 1, ok1), (p + 2, ok2))], 1))
            # FORM
            fr = out['form_idx']
            c = rec[fr, C_CUR]; X = rec[fr, C_X].clamp_min(0); X = torch.where(rec[fr, C_SWIRE] >= 0, rec[fr, C_SWIRE], X)
            tok0 = b['tok0']; first = tok0[X] + b['wa'][X]
            word = b['cw'] < 0; rt = b['tok0'][b['wire']] + b['p']
            lastw = torch.full((len(b['wt']),), -1, dtype=torch.long).scatter_reduce(0, b['wire'][word], rt[word], 'amax')
            lw = lastw[X]
            okc = left[c] >= 1; okn = right[c] >= 1; op = rec[fr, C_OPEN]
            F['pi'].append(torch.stack([at(c - 1, okc), at(first, torch.ones_like(okc)), at(lw, lw >= 0), at(c, torch.ones_like(okc)), at(c + 1, okn)], 1))
            F['end'].append(isend[c]); F['w'].append(b['wid'][c]); F['gap'].append(b['gb'][c]); F['popen'].append(at(op, op >= 0))
            F['lab'].append(lab[fr]); F['logits'].append(out['form']); F['xt'].append(rec[fr, C_XT])
            F['msg'].append(msg[fr]); F['c'].append(left[c])
            if (s // a.bs) % 20 == 0: print(f'{s + len(bm)}/{len(ms)} messages', flush=True)
    res = {}
    for pre, d in (('P_', P), ('F_', F)):
        for k, v in d.items(): res[pre + k] = torch.cat(v).numpy()
    np.savez(a.out, msgs=ms, gvocab=np.array(D.gvocab, dtype=object), vocab=np.array(D.vocab, dtype=object), **res)
    print('saved', a.out, {k: v.shape for k, v in res.items()})


def load(p):
    return dict(np.load(p, allow_pickle=True))


def top(pi, end):
    """the top kind of a word (0..63), 64 for </s> or no word"""
    t = pi.astype(np.float32).argmax(1); return np.where(end | (pi.astype(np.float32).sum(1) < 0.5), 64, t)


def kind_words(d, col, kk, n=4):
    """the commonest words of each top kind at word column col (an illustration of the learned kind)"""
    voc = d['vocab']; w = d['P_w'][:, col]; res = {}
    for k in np.unique(kk):
        c = {}
        for x in w[(kk == k) & (w >= 0)]: c[x] = c.get(x, 0) + 1
        res[k] = ', '.join(str(voc[x]) for x, _ in sorted(c.items(), key=lambda t: -t[1])[:n])
    return res


def table(paths):
    d = load(paths[0]); tr = load(paths[1]) if len(paths) > 1 else None
    out = {}
    lab = d['P_lab']; pred = d['P_logits'].argmax(1); xt = d['P_xt']; w = pred != lab
    k0 = top(d['P_pi'][:, 1], np.zeros(len(lab), bool)); k1 = top(d['P_pi'][:, 2], d['P_end'][:, 0]); k2 = top(d['P_pi'][:, 3], d['P_end'][:, 1])
    out['PLACE'] = {'n': int(len(lab)), 'errors': int(w.sum())}
    cnt = {}
    for g, p_, x in zip(lab[w], pred[w], xt[w]): cnt[f'{XT[x]}: {KEYS[g]} -> {KEYS[p_]}'] = cnt.get(f'{XT[x]}: {KEYS[g]} -> {KEYS[p_]}', 0) + 1
    out['PLACE']['errors by (wire type: gold -> predicted)'] = dict(sorted(cnt.items(), key=lambda x: -x[1])[:16])
    # the next word: end, or its top kind; how concentrated the head/dependent errors are
    hd = w & (xt == 0) & np.isin(lab, [0, 1]) & np.isin(pred, [0, 1])
    out['PLACE']['nominal head <-> dependent errors'] = int(hd.sum())
    for nm, kk, col in (('p+1', k1, 2), ('p+2', k2, 3)):
        kw = kind_words(d, col, kk); c = {}
        for x in kk[hd]: c[x] = c.get(x, 0) + 1
        allc = {}
        for x in kk[(xt == 0) & np.isin(lab, [0, 1])]: allc[x] = allc.get(x, 0) + 1
        out['PLACE'][f'head/dependent errors by the top kind of {nm} (kind: errors / nominal head-or-dependent records)'] = {
            ('end' if k == 64 else f'k{k} ({kw[k]})'): f'{v} / {allc[k]}' for k, v in sorted(c.items(), key=lambda x: -x[1])[:12]}
        out['PLACE'][f'head/dependent errors where {nm} is end'] = int((hd & (kk == 64)).sum())
    eb = {}
    for nm, m in (('p+1 is end (the last word)', d['P_end'][:, 0]), ('p+1 is a word', ~d['P_end'][:, 0])):
        eb[nm] = {'records': int(m.sum()), 'errors': int((w & m).sum()), 'nominal head/dependent errors': int((hd & m).sum())}
    out['PLACE']['by end'] = eb
    if tr is not None:
        # a lookup (wire type, kind p, kind p+1 [, kind p+2]) -> majority gold key on the training dump: how many of the
        # frozen model's errors it would decide right (and how many of its right records it would break)
        tl = tr['P_lab']; txt = tr['P_xt']
        t0 = top(tr['P_pi'][:, 1], np.zeros(len(tl), bool)); t1 = top(tr['P_pi'][:, 2], tr['P_end'][:, 0]); t2 = top(tr['P_pi'][:, 3], tr['P_end'][:, 1])
        tm1 = top(tr['P_pi'][:, 0], tr['P_pi'][:, 0].astype(np.float32).sum(1) < 0.5); km1 = top(d['P_pi'][:, 0], d['P_pi'][:, 0].astype(np.float32).sum(1) < 0.5)
        res = {}
        for nm, kt, kd in (('(type, kind p)', (txt, t0), (xt, k0)), ('(type, kind p, kind p+1)', (txt, t0, t1), (xt, k0, k1)),
                           ('(type, kind p-1, kind p, kind p+1)', (txt, tm1, t0, t1), (xt, km1, k0, k1)),
                           ('(type, kind p, kind p+1, kind p+2)', (txt, t0, t1, t2), (xt, k0, k1, k2))):
            key_t = np.ravel_multi_index(kt, [5] + [65] * (len(kt) - 1)); key_d = np.ravel_multi_index(kd, [5] + [65] * (len(kd) - 1))
            tab = {}
            for kk_, g in zip(key_t, tl):
                c = tab.setdefault(kk_, np.zeros(NK, np.int64)); c[g] += 1
            maj = np.array([tab[k_].argmax() if k_ in tab else -1 for k_ in key_d]); seen = maj >= 0
            res[nm] = {'dev records seen in train': int(seen.sum()), 'lookup right on the frozen errors': int((w & seen & (maj == lab)).sum()),
                       'lookup right on nominal head/dependent errors': int((hd & seen & (maj == lab)).sum()),
                       'lookup errors overall (seen records)': int((seen & (maj != lab)).sum()), 'frozen errors on the seen records': int((seen & w).sum())}
        out['PLACE']['majority lookup from the training dump'] = res
    # FORM
    lab = d['F_lab']; lg = d['F_logits']; pred = lg.argmax(1); xt = d['F_xt']; w = pred != lab; end = d['F_end']
    out['FORM'] = {'n': int(len(lab)), 'errors': int(w.sum()),
                   'by wire type (errors / n)': {XT[x]: f'{int((w & (xt == x)).sum())} / {int((xt == x).sum())}' for x in np.unique(xt)},
                   'at the close after the last word (errors / n)': f'{int((w & end).sum())} / {int(end.sum())}',
                   'inside the text (errors / n)': f'{int((w & ~end).sum())} / {int((~end).sum())}'}
    cnt = {}
    for g, p_, x in zip(lab[w], pred[w], xt[w]): cnt[f'{XT[x]}: {FORMS[g]} -> {FORMS[p_]}'] = cnt.get(f'{XT[x]}: {FORMS[g]} -> {FORMS[p_]}', 0) + 1
    out['FORM']['errors by (wire type: gold -> predicted)'] = dict(sorted(cnt.items(), key=lambda x: -x[1])[:14])
    kn = top(d['F_pi'][:, 3], end); c = {}; allc = {}
    kw = kind_words(dict(vocab=d['vocab'], P_w=d['F_w'][:, None]), 0, kn)
    for x in kn[w]: c[x] = c.get(x, 0) + 1
    for x in kn: allc[x] = allc.get(x, 0) + 1
    out['FORM']['errors by the next word\'s top kind (errors / records)'] = {('end' if k == 64 else f'k{k} ({kw[k]})'): f'{v} / {allc[k]}' for k, v in sorted(c.items(), key=lambda x: -x[1])[:10]}
    gv = list(d['gvocab']); gp = d['F_gap']; c = {}
    for g in gp[w]: c[g] = c.get(g, 0) + 1
    out['FORM']['errors by the punctuation after the wire (errors / records)'] = {repr(gv[g]): f'{v} / {int((gp == g).sum())}' for g, v in sorted(c.items(), key=lambda x: -x[1])[:10]}
    print(json.dumps(out, indent=1)); return out


def fit(l0, y, X, l2, Xd, l0d, iters=300, idx=None, idxd=None, nidx=0, l2x=1e-3):
    """zero-start linear correction of logits l0 (n, C) by X (n, F) @ Wc (F, C) + b (C) [+ a table Tb[idx] (nidx, C), the
    crossed kinds, also zero at the start]; illegal logits (-1e9) stay illegal; Adam full batch with L2 -> dev and train
    logits, |W|"""
    l0, Xt, Xv, l0v = [torch.as_tensor(v, dtype=torch.float32) for v in (l0, X, Xd, l0d)]
    y = torch.as_tensor(y).long(); C = l0.shape[1]
    Wc = torch.zeros(Xt.shape[1], C, requires_grad=True); bc = torch.zeros(C, requires_grad=True); ps = [Wc, bc]
    if nidx:
        Tb = torch.zeros(nidx, C, requires_grad=True); ps.append(Tb); it_, id_ = torch.as_tensor(idx).long(), torch.as_tensor(idxd).long()
    opt = torch.optim.Adam(ps, lr=0.01)
    def z_(l, X_, i_):
        z = l + X_ @ Wc + bc
        return z + Tb[i_] if nidx else z
    for it in range(iters):
        opt.zero_grad(); z = z_(l0, Xt, it_ if nidx else None)
        loss = nn.functional.cross_entropy(z, y) + l2 * (Wc ** 2).sum() + (l2x * (Tb ** 2).sum() if nidx else 0); loss.backward(); opt.step()
    with torch.no_grad():
        zd = z_(l0v, Xv, id_ if nidx else None); zt = z_(l0, Xt, it_ if nidx else None)
    return zd.numpy(), zt.numpy(), float(Wc.detach().norm()) + (float(Tb.detach().norm()) if nidx else 0.0)


def per_type(X, xt, types):
    """every feature once per listed wire type (zero elsewhere)"""
    return np.concatenate([X * (xt == t)[:, None] for t in types], 1)


def probe_place(a):
    tr, dv = load(a.train), load(a.dev)
    def feats(d, which):
        pi = d['P_pi'].astype(np.float32); xt = d['P_xt']; e = d['P_end'].astype(np.float32)
        parts = []
        if 'n1' in which: parts += [pi[:, 2], e[:, :1]]
        if 'n2' in which: parts += [pi[:, 3], e[:, 1:]]
        if 'm1' in which: parts.append(pi[:, 0])
        X = np.concatenate(parts, 1)
        return per_type(X, xt, (0, 3, 1, 2))
    def cross(d):
        """the incoming word's top kind x the next word's top kind (or end), per wire type: a table index (5 x 65 x 65)"""
        k0 = top(d['P_pi'][:, 1], np.zeros(len(d['P_lab']), bool)); k1 = top(d['P_pi'][:, 2], d['P_end'][:, 0])
        return np.ravel_multi_index((d['P_xt'], k0, k1), (5, 65, 65))
    base = (dv['P_logits'].argmax(1) != dv['P_lab'])
    out = {'train PLACE records': int(len(tr['P_lab'])), 'dev PLACE records': int(len(dv['P_lab'])),
           'frozen': {'dev errors': int(base.sum()), 'train errors': int((tr['P_logits'].argmax(1) != tr['P_lab']).sum())}}
    def report(name, zd, zt, wn, nf):
        wd = zd.argmax(1) != dv['P_lab']; xt = dv['P_xt']; lab = dv['P_lab']
        hd = (xt == 0) & np.isin(lab, [0, 1])
        r = {'features': nf, 'dev errors': int(wd.sum()), 'train errors': int((zt.argmax(1) != tr['P_lab']).sum()),
             'fixed / broken': [int((base & ~wd).sum()), int((~base & wd).sum())], '|W|': round(wn, 2),
             'by gold key': {KEYS[k]: [int((base & (lab == k)).sum()), int((wd & (lab == k)).sum())] for k in np.unique(lab) if (base & (lab == k)).sum() or (wd & (lab == k)).sum()},
             'nominal head/dependent': [int((base & hd).sum()), int((wd & hd).sum())],
             'clause': [int((base & (xt == 3)).sum()), int((wd & (xt == 3)).sum())]}
        out[name] = r; print(name, json.dumps(r), flush=True)
    for name, which in (('bias per type only', ()), ('(a1) p+1', ('n1',)), ('(a2) p+1, p+2', ('n1', 'n2')),
                        ('(a3) p-1, p+1, p+2', ('n1', 'n2', 'm1')), ('(a4) p-1, p+1, p+2, p x p+1', ('n1', 'n2', 'm1', 'x'))):
        if not which:
            X = per_type(np.ones((len(tr['P_lab']), 1), np.float32), tr['P_xt'], (0, 3, 1, 2)); Xd = per_type(np.ones((len(dv['P_lab']), 1), np.float32), dv['P_xt'], (0, 3, 1, 2))
        else: X, Xd = feats(tr, which), feats(dv, which)
        xs = dict(idx=cross(tr), idxd=cross(dv), nidx=5 * 65 * 65, l2x=a.l2x) if 'x' in which else {}
        zd, zt, wn = fit(tr['P_logits'], tr['P_lab'], X, a.l2, Xd, dv['P_logits'], a.iters, **xs)
        report(name, zd, zt, wn, int(X.shape[1]))
    return out


def probe_form(a):
    tr, dv = load(a.train), load(a.dev)
    G = int(max(tr['F_gap'].max(), dv['F_gap'].max())) + 1
    def feats(d, which):
        pi = d['F_pi'].astype(np.float32); xt = d['F_xt']; parts = []
        if 'last' in which: parts.append(pi[:, 0])           # the word before the close
        if 'lastm' in which: parts.append(pi[:, 2])          # the wire's last word member
        if 'first' in which: parts.append(pi[:, 1])          # the wire's first word
        if 'gap' in which: parts.append(np.eye(G, dtype=np.float32)[d['F_gap']])
        if 'end' in which: parts.append(d['F_end'][:, None].astype(np.float32))
        if 'n2' in which: parts.append(pi[:, 4])             # the word after the next
        X = np.concatenate(parts, 1)
        return per_type(X, xt, (1, 3))
    base = (dv['F_logits'].argmax(1) != dv['F_lab'])
    out = {'train FORM records': int(len(tr['F_lab'])), 'dev FORM records': int(len(dv['F_lab'])),
           'frozen': {'dev errors': int(base.sum()), 'train errors': int((tr['F_logits'].argmax(1) != tr['F_lab']).sum())}}
    for name, which in (('(b1) last word before the close', ('last',)), ('(b2) + first word', ('last', 'first')),
                        ('(b3) + punctuation after the wire, end flag', ('last', 'first', 'gap', 'end')),
                        ('(b4) + last word member, word after next', ('last', 'first', 'gap', 'end', 'lastm', 'n2')),
                        ('(b5) punctuation and end only', ('gap', 'end'))):
        X, Xd = feats(tr, which), feats(dv, which)
        zd, zt, wn = fit(tr['F_logits'], tr['F_lab'], X, a.l2, Xd, dv['F_logits'], a.iters)
        wd = zd.argmax(1) != dv['F_lab']; xt = dv['F_xt']; end = dv['F_end']
        r = {'features': int(X.shape[1]), 'dev errors': int(wd.sum()), 'train errors': int((zt.argmax(1) != tr['F_lab']).sum()),
             'fixed / broken': [int((base & ~wd).sum()), int((~base & wd).sum())], '|W|': round(wn, 2),
             'relation / clause (frozen -> probe)': [[int((base & (xt == 1)).sum()), int((wd & (xt == 1)).sum())], [int((base & (xt == 3)).sum()), int((wd & (xt == 3)).sum())]],
             'after the last word (frozen -> probe)': [int((base & end).sum()), int((wd & end).sum())]}
        out[name] = r; print(name, json.dumps(r), flush=True)
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('args', nargs='*')
    ap.add_argument('--set', default='dev'); ap.add_argument('--n', type=int, default=0); ap.add_argument('--threads', type=int, default=4)
    ap.add_argument('--bs', type=int, default=16); ap.add_argument('--l2', type=float, default=1e-4); ap.add_argument('--l2x', type=float, default=1e-3)
    ap.add_argument('--iters', type=int, default=300); ap.add_argument('--json', default='')
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    res = None
    if a.cmd == 'dump': a.run, a.out = a.args; dump(a)
    elif a.cmd == 'table': res = table(a.args)
    elif a.cmd == 'probe-place': a.train, a.dev = a.args; res = probe_place(a)
    elif a.cmd == 'probe-form': a.train, a.dev = a.args; res = probe_form(a)
    if a.json and res is not None: json.dump(res, open(a.json, 'w'), indent=1)
