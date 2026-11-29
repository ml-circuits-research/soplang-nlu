"""brainVSS E7: training the reader on the text's star (e7lib.py), and its measures on the dev split.

Loss, per message (averaged within the message first, then over messages; Astra's advice):
  attraction  mean over the accepted readings p of 1 - cos(S, S*_p)
  margin      mean over (accepted p, near miss n) pairs of tau * softplus((m + cos(S, S*_n) - cos(S, S*_p)) / tau);
              judged rejections weigh 1, one-edit variants --w-var (generated, not judged)
  gates       auxiliary: E1's own losses (key and gate cross-entropies, close atoms, per-wire cosine) on the forced
              accepted history, weight --w-gate, decaying linearly to --w-gate-end over training
In training the forced accepted history is one of the message's histories (beam plus gold), so the loss can move
probability onto it; at measurement only the reader's own beam is used (the text alone).

Measured on the dev split (messages E1 never trained on, beam histories only), on each message's challenge pool
(accepted readings, judged rejections, one-edit variants): top-1 accepted, per-text pair ordering, pooled AUC, the
margin between the lowest accepted reading and the highest near miss; the same on the judged-only pool.

  python train.py --train <prefix> --train-targets <npz> --dev <prefix> --dev-targets <npz> --init <E1 run dir>
                  --out <dir> [--epochs 1] [--bs 24] [--lr 0.002] [--margin 0.05] [--tau 0.02] [--w-var 0.3]
                  [--w-gate 1.0] [--w-gate-end 0.0] [--eval-only] [--hard-keys] [--alpha 1]
"""
import argparse, json, math, os, sys, time
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from e7lib import Data7, Targets, history_logp, soft_stars, mix, cosine, load_model, word_stars, gap_stars, e1train, prefix_scores


def auc(pos, neg):
    if not len(pos) or not len(neg): return None
    s = np.concatenate([pos, neg]); r = np.argsort(np.argsort(s)) + 1
    return float((r[:len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def text_stars(model, D, ids_by_mid, mids, dev, Wl, use_gold, alpha, hard=False, grad=False, bs=24, hists=None):
    """S(text) for messages -> dict mid -> (S (D,) complex, retained norm, n histories, weight of gold); with a dict
    `hists`, also mid -> (each used history's hard-key star, its weight, gold flag, beam rank) for the coverage measures"""
    res = {}
    ctx = torch.enable_grad() if grad else torch.no_grad()
    with ctx:
        for s in range(0, len(mids), bs):
            ms = mids[s:s + bs]
            ids = [i for m in ms for i in ids_by_mid[m]]
            b = D.batch(ids, dev)
            out = e1train.forward(model, b, want_cos=False)
            lp = history_logp(out, b); Sh = soft_stars(model, b, out, Wl, hard=hard)
            # the reader's own beam: every history it read, including the one equal to the forced accepted history
            # (prep_inst.py keeps that one once, as the gold instance with its beam rank >= 0). E7 (before 2026-11-29
            # late) used igold == 0 here, which dropped the beam's own accepted history from dev mixtures.
            use = torch.ones_like(lp, dtype=torch.bool) if use_gold else (b['igold'] == 0) | (b['irank'] >= 0)
            um, S, w, norm = mix(Sh, lp, b['imid'], use, alpha)
            gw = torch.zeros(len(um), device=dev).index_add(0, torch.unique(b['imid'], return_inverse=True)[1], w * (b['igold'] == 1))
            Hh = soft_stars(model, b, out, Wl, hard=True) if hists is not None else None
            for j, m in enumerate(um.tolist()):
                sel = (b['imid'] == m) & use
                res[m] = (S[j].cpu(), float(norm[j]), int(sel.sum()), float(gw[j]))
                if Hh is not None:
                    k = torch.nonzero(sel)[:, 0]
                    hists[m] = (Hh[k].cpu(), w[k].cpu().numpy(), b['igold'][k].cpu().numpy(), b['irank'][k].cpu().numpy())
    return res


def measure(res, T, label):
    """chooser and verifier measures of the text stars on each message's candidate pool"""
    out = {}
    for pool, kinds in (('challenge (accepted + rejections + variants)', (0, 1, 2)), ('judged (accepted + rejections)', (0, 1))):
        top1, cov, pairs, margins, P, N, low_beats_hard = [], [], [], [], [], [], []
        by_na = {}
        for m, (S, norm, nh, gw) in res.items():
            idx = [i for i in T.by_mid.get(m, []) if T.kind[i] in kinds]
            if not idx: continue
            lab = T.lab[idx]
            if not (lab == 1).any() or not (lab == 0).any(): continue
            c = cosine(S[None].to(torch.complex64), T.stars(idx, 'cpu')).numpy()
            pc, nc = c[lab == 1], c[lab == 0]
            P += list(pc); N += list(nc)
            t = bool(pc.max() > nc.max()); top1.append(t)
            pairs.append(float((pc[:, None] > nc[None, :]).mean()))
            margins.append(float(pc.min() - nc.max())); low_beats_hard.append(bool(pc.min() > nc.max()))
            na = min(int((lab == 1).sum()), 3); by_na.setdefault(na, []).append(t)
        if not top1: continue
        out[pool] = {'messages': len(top1), 'top-1 accepted': round(float(np.mean(top1)), 4),
                     'per-text pair ordering': round(float(np.mean(pairs)), 4), 'pooled AUC': round(auc(np.array(P), np.array(N)), 4),
                     'lowest accepted above the highest near miss': round(float(np.mean(low_beats_hard)), 4),
                     'mean margin (lowest accepted - highest near miss)': round(float(np.mean(margins)), 4),
                     'mean cos to accepted / near misses': [round(float(np.mean(P)), 4), round(float(np.mean(N)), 4)],
                     'top-1 by accepted readings (1, 2, 3+)': {str(k): [round(float(np.mean(v)), 4), len(v)] for k, v in sorted(by_na.items())}}
    out['mean retained norm of the mixture'] = round(float(np.mean([r[1] for r in res.values()])), 4)
    out['mean histories per message'] = round(float(np.mean([r[2] for r in res.values()])), 2)
    return {label: out}


def coverage(hists, res, T, label, thr=0.999):
    """beam coverage on the dev split: does the reader's beam hold an accepted circuit? Two definitions:
    `same moves` (the forced history of the first accepted circuit is among the beam's histories, as prep_inst.py
    finds it) and `any accepted` (some beam history's hard-key star is the S* of an accepted reading, cos > thr: the same
    structure and keys; E1 never points, so circuits with pointers are never matched). Also the beam's probability mass
    on accepted histories, whether the top history is accepted (the reader's own top-1), and the challenge chooser's
    top-1 split by coverage."""
    n = same = anyacc = 0; mass, top, ch_cov, ch_unc = [], [], [], []
    TAU = (0.5, 0.6, 0.7, 0.8, 0.9, 0.95); rd = {t: [] for t in TAU}      # 1-3 readings: (count, an accepted one among them)
    for m, (H, w, g, rk) in hists.items():
        idx = T.by_mid.get(m, [])
        if not idx: continue
        lab = T.lab[idx]; acc = [i for i, l in zip(idx, lab) if l == 1]
        if not acc: continue
        n += 1; same += int(bool(((g == 1) & (rk >= 0)).any()))
        if len(w) == 0:                 # the reader wrote no reading (a decoding error): uncovered, no circuit
            mass.append(0.0); top.append(False)
            for t in TAU: rd[t].append((0, False))
            continue
        c = cosine(H[:, None, :], T.stars(acc, 'cpu')[None]).numpy()      # histories x accepted readings
        hit = (c > thr).any(1)
        # the reader's circuits: histories with the same hard-key star are one circuit (weights summed)
        grp = []
        for i in np.argsort(-w):
            for gi in grp:
                if float(cosine(H[i][None], H[gi[0]][None])) > thr: gi.append(int(i)); break
            else: grp.append([int(i)])
        gw = [(float(w[g].sum()), bool(hit[g].any())) for g in grp]; gw.sort(key=lambda x: -x[0])
        for t in TAU:
            cum, k = 0.0, 0
            while k < min(3, len(gw)):
                cum += gw[k][0]; k += 1
                if cum >= t: break
            rd[t].append((k, any(x[1] for x in gw[:k])))
        anyacc += int(hit.any()); mass.append(float(w[hit].sum())); top.append(bool(gw[0][1]))
        S = res[m][0]; cc = cosine(S[None].to(torch.complex64), T.stars(idx, 'cpu')).numpy()
        if (lab == 0).any(): (ch_cov if hit.any() else ch_unc).append(bool(cc[lab == 1].max() > cc[lab == 0].max()))
    r4 = lambda x: round(float(x), 4)
    return {label: {'messages with an accepted reading': n, 'coverage, same moves as the forced accepted history': r4(same / max(1, n)),
                    'coverage, any accepted circuit (hard-key star = S*)': r4(anyacc / max(1, n)),
                    'beam mass on accepted histories': r4(np.mean(mass)), 'top circuit accepted (reader top-1; histories of one circuit summed)': r4(np.mean(top)),
                    'challenge top-1 where covered / not covered': [r4(np.mean(ch_cov)) if ch_cov else None, len(ch_cov), r4(np.mean(ch_unc)) if ch_unc else None, len(ch_unc)],
                    '1-3 readings (add circuits by weight until their mass reaches tau)': {str(t): {
                        'accepted among the readings': r4(np.mean([x[1] for x in v])), 'mean readings': r4(np.mean([x[0] for x in v])),
                        'single readings': r4(np.mean([x[0] == 1 for x in v])),
                        'single readings wrong (of singles)': r4(np.mean([not x[1] for x in v if x[0] == 1])) if any(x[0] == 1 for x in v) else None}
                        for t, v in rd.items()}}}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--train'); ap.add_argument('--train-targets'); ap.add_argument('--dev', required=True); ap.add_argument('--dev-targets', required=True)
    ap.add_argument('--init', required=True); ap.add_argument('--out', required=True)
    ap.add_argument('--epochs', type=float, default=1); ap.add_argument('--bs', type=int, default=24); ap.add_argument('--lr', type=float, default=0.002)
    ap.add_argument('--margin', type=float, default=0.05); ap.add_argument('--tau', type=float, default=0.02); ap.add_argument('--w-var', type=float, default=0.3)
    ap.add_argument('--w-margin', type=float, default=1.0)
    ap.add_argument('--w-gate', type=float, default=1.0); ap.add_argument('--w-gate-end', type=float, default=0.0)
    ap.add_argument('--alpha', type=float, default=1.0); ap.add_argument('--hard-keys', action='store_true')
    ap.add_argument('--no-gold-in-mix', action='store_true'); ap.add_argument('--eval-only', action='store_true')
    ap.add_argument('--eval-every', type=int, default=0); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--cpu', action='store_true')
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--dev-limit', type=int, default=0)
    ap.add_argument('--w-hist', type=float, default=0.0, help='E7b: -log of the mixture weight on accepted histories (beam + forced)')
    ap.add_argument('--w-prefix', type=float, default=0.0, help='E7b: prefix survival hinge of the forced accepted history')
    ap.add_argument('--prefix-margin', type=float, default=1.0); ap.add_argument('--prefix-tau', type=float, default=0.5)
    ap.add_argument('--train-limit', type=int, default=0, help='E7b: only the first N training messages (by message id)')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    dev = torch.device('cpu' if a.cpu else 'cuda'); torch.set_num_threads(a.threads)
    torch.manual_seed(a.seed); np.random.seed(a.seed); t0 = time.time()
    sets = ([a.train] if a.train else []) + [a.dev]
    vocab, gvoc = {}, {}
    for p in sets:
        for w in json.load(open(p + '.vocab.json')): vocab.setdefault(w, len(vocab))
        for g in json.load(open(p + '.gaps.json')): gvoc.setdefault(g, len(gvoc))
    TR = Data7(a.train, vocab, gvoc) if a.train else None
    DV = Data7(a.dev, vocab, gvoc)
    words, gaps = list(vocab), list(gvoc)
    W = torch.as_tensor(word_stars(words, 1024)).to(dev); Wl = torch.as_tensor(word_stars([w.lower() for w in words], 1024)).to(dev)
    G = torch.as_tensor(gap_stars(gaps, 1024)).to(dev)
    model, iargs, ck = load_model(a.init, dev, W, G)
    TT = Targets(a.train_targets) if a.train_targets else None
    DT = Targets(a.dev_targets)
    dmids = [int(m) for m in DV.mids if int(m) in DT.by_mid]
    if a.dev_limit: dmids = dmids[:a.dev_limit]
    print(f'data: train {0 if TR is None else len(TR.mids)} messages / {0 if TR is None else TR.n} histories; dev {len(dmids)} messages / {DV.n} histories; {time.time()-t0:.0f}s', flush=True)
    res = {'args': vars(a), 'init args': iargs, 'learned parameters': int(sum(p.numel() for p in model.parameters()))}
    def dev_eval(tag):
        model.eval()
        hs = {}
        r = text_stars(model, DV, DV.by_mid, dmids, dev, Wl, use_gold=False, alpha=a.alpha, hard=a.hard_keys, hists=hs)
        model.train()
        out = measure(r, DT, tag); out[tag].update(coverage(hs, r, DT, 'beam coverage')); return out
    res.update(dev_eval('dev, before training'))
    print(json.dumps(res, indent=1)[-3000:], flush=True)
    if not a.eval_only:
        tmids = np.array([int(m) for m in TR.mids if int(m) in TT.by_mid])
        if a.train_limit: tmids = np.sort(tmids)[:a.train_limit]
        steps = int(math.ceil(len(tmids) / a.bs) * a.epochs)
        opt = torch.optim.Adam(model.parameters(), lr=a.lr)
        sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=0.1)
        step = 0; t1 = time.time(); log = []
        while step < steps:
            np.random.shuffle(tmids)
            for s in range(0, len(tmids), a.bs):
                if step >= steps: break
                ms = tmids[s:s + a.bs].tolist()
                ids = [i for m in ms for i in TR.by_mid[m]]
                b = TR.batch(ids, dev)
                wg = a.w_gate + (a.w_gate_end - a.w_gate) * step / max(1, steps - 1)
                out = e1train.forward(model, b, want_cos=wg > 0)
                lp, raw = history_logp(out, b, per_record=True); Sh = soft_stars(model, b, out, Wl, hard=a.hard_keys)
                use = ((b['igold'] == 0) | (b['irank'] >= 0)) if a.no_gold_in_mix else torch.ones_like(lp, dtype=torch.bool)     # natural beam: the forced history only when the beam read it
                um, S, w, norm = mix(Sh, lp, b['imid'], use, a.alpha)
                att, mar, ncos = [], [], []
                for j, m in enumerate(um.tolist()):
                    idx = TT.by_mid[m]; lab = torch.as_tensor(TT.lab[idx], device=dev); kind = torch.as_tensor(TT.kind[idx], device=dev)
                    c = cosine(S[j][None], TT.stars(idx, dev))
                    pc, nc = c[lab == 1], c[lab == 0]
                    att.append((1 - pc).mean())
                    nw = torch.where(kind[lab == 0] == 1, 1.0, a.w_var)
                    if len(nc) and float(nw.sum()) > 0:
                        sp = a.tau * torch.nn.functional.softplus((a.margin + nc[None, :] - pc[:, None]) / a.tau)
                        mar.append((sp * nw[None, :]).sum() / (nw.sum() * len(pc)))
                L = {'attraction': torch.stack(att).mean(), 'margin': a.w_margin * (torch.stack(mar).mean() if mar else torch.zeros((), device=dev))}
                inv = torch.unique(b['imid'], return_inverse=True)[1]
                if a.w_hist > 0:
                    # the accepted histories of the mixture: the forced one, and any beam history whose hard-key star is an
                    # accepted reading's S* (another accepted reading the beam found)
                    with torch.no_grad():
                        Hh = soft_stars(model, b, out, Wl, hard=True); acc = (b['igold'] == 1).clone()
                        for j, m in enumerate(um.tolist()):
                            k = torch.nonzero((inv == j) & (b['igold'] == 0))[:, 0]
                            ia = [i for i, l in zip(TT.by_mid[m], TT.lab[TT.by_mid[m]]) if l == 1]
                            if len(k) and ia: acc[k] = (cosine(Hh[k][:, None], TT.stars(ia, dev)[None]) > 0.999).any(1)
                    wa = torch.zeros(len(um), device=dev).index_add(0, inv, w * acc * use)
                    has = torch.zeros(len(um), device=dev).index_add(0, inv, (acc & use).float()) > 0
                    if bool(has.any()): L['history'] = a.w_hist * (-torch.log(wa[has].clamp_min(1e-8))).mean()
                if a.w_prefix > 0:
                    # prefix survival: at every word, the forced accepted history's prefix score should beat the weakest
                    # prefix of the beam's own histories (all of which survived every pruning) by a margin; a word where a
                    # beam history shares the forced prefix (equal score) costs nothing
                    P = prefix_scores(raw, b); Lm = P.shape[1]
                    gl, nb = [], 0
                    for j in range(len(um)):
                        g = torch.nonzero((inv == j) & (b['igold'] == 1))[:, 0]; k = torch.nonzero((inv == j) & (b['igold'] == 0))[:, 0]
                        if not len(g) or not len(k): continue
                        n = int(b['ilen'][g[0]]); Pg = P[g[0], :n]; Pk = P[k, :n]
                        shared = ((Pk - Pg[None]).abs() < 1e-4).any(0)
                        c = Pk.min(0).values
                        h = a.prefix_tau * torch.nn.functional.softplus((a.prefix_margin + c - Pg) / a.prefix_tau)
                        gl.append((h * (~shared)).mean())
                    if gl: L['prefix'] = a.w_prefix * torch.stack(gl).mean()
                if wg > 0:
                    gold = b['igold'] == 1
                    b2 = dict(b); b2['rweight'] = b['rweight'] * gold[b['rmsg']].float(); b2['wweight'] = b['wweight'] * gold[b['wloc']].float()
                    LG = e1train.losses(out, b2)
                    L['gates (aux)'] = wg * sum(LG.values())
                loss = sum(L.values())
                opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0); opt.step(); sched.step()
                step += 1
                if step % 25 == 0 or step == steps:
                    gwt = float((w * (b['igold'] == 1)).sum() / len(um))
                    line = f'step {step}/{steps} ' + ' '.join(f'{k} {v.item():.4f}' for k, v in L.items()) + f' | gold weight {gwt:.3f} norm {float(norm.mean()):.3f} | {time.time()-t1:.0f}s'
                    print(line, flush=True); log.append(line)
                if a.eval_every and step % a.eval_every == 0 and step < steps:
                    r = dev_eval(f'dev, step {step}'); print(json.dumps(r), flush=True); res.update(r)
        res['train seconds'] = round(time.time() - t1); res['log'] = log[-8:]; res['steps'] = steps
        torch.save({'state': model.state_dict(), 'args': iargs, 'e7 args': vars(a), 'words': ck.get('words'), 'gaps': ck.get('gaps')}, a.out + '/model.pt')
        res.update(dev_eval('dev, after training'))
    print(json.dumps({k: v for k, v in res.items() if k.startswith('dev')}, indent=1), flush=True)
    json.dump(res, open(a.out + '/result.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
