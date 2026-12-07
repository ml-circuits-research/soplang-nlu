"""brainVSS E1 --msg-star: a CPU probe of the whole-message context before any GPU time (RUNS.md, "Whole-message context").

A frozen model (every trained parameter fixed) gets the --msg-star context (model.msg_context) and only the new reads UM,
UM2 (zero at the start) are fitted, with the training losses (train.losses, --loss-share's total), on a sample of training
messages; the teacher-forced decisions of the dev split (the records train.py's table uses: msgs[:, 8] == 1) are compared
with the frozen model's own: fixed, broken, per record kind and in the error groups of rootcause/k14-official-errors.md
(auxiliary / verb keys, nominal head / dependent keys, the open gate's clause / nominal choice, nominal closes, clause
forms) and per message length. Step 0 is checked to read exactly as the model without the flag.

  python msgstar_probe.py <run dir> <records prefix (train)> <out.json> [--n 4000] [--epochs 2] [--bs 64] [--lr 0.003]
                          [--decay 0.8] [--max 0] [--threads 4] [--dev-n 0]
CPU only (CUDA_VISIBLE_DEVICES="")."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, math, os, sys, time
os.environ['CUDA_VISIBLE_DEVICES'] = ''
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import train as T
from model import E1, word_stars, gap_stars
from plateau import MapData
from prep import K, KEYS, XT, OPEN_LAB, FORMS, C_KIND, C_LAB, C_XT

KN = ('PLACE', 'CHILD', 'CLAIM', 'CLOSE', 'OPEN', 'FORM', 'GATHER', 'REOPEN', 'POINT', 'POINTC')


def build(ck, D, msg, decay, mx):
    a = ck['args']
    assert list(ck['words'][:len(D.vocab)]) == list(D.vocab), 'the records\' vocabulary is not a prefix of the model\'s'
    W = torch.as_tensor(word_stars(ck['words'], a['D'])); G = torch.as_tensor(gap_stars(ck['gaps'], a['D']))
    m = E1(a['D'], W, G, M=a['M'], beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False), stack=a.get('stack', False),
           coord=a.get('coord', False), gm=a.get('gm', 0), pairlin=a.get('pairlin', False), rp=a.get('rp', False), starread=a.get('starread', 0),
           fast_real=True, fast_votes=True, starread_lin=a.get('starread_lin', False), look_lex=a.get('look_lex', False),
           C=a.get('C', 64), C2=a.get('C2', 64), CK=a.get('CK', 64), lex_rows=a.get('lex_rows', 0), kind_rows=a.get('kind_rows', 0),
           no_stations=a.get('no_stations', False), msg_star=msg, msg_decay=decay, msg_max=mx)
    sd = {k: v for k, v in ck['state'].items() if k not in ('W', 'G', 'DV')}
    r = m.load_state_dict(sd, strict=False)
    assert set(r.missing_keys) <= {'W', 'G', 'UM', 'UM2'}, r.missing_keys
    return m


def decisions(m, D, ms, bs):
    """per dev record of the asked kinds: kind, label, the reader's choice, X type, message length (words), message"""
    out = {k: [] for k in ('kind', 'lab', 'pred', 'xt', 'len', 'msg')}; m.eval()
    with torch.no_grad():
        for s in range(0, len(ms), bs):
            bm = np.sort(ms[s:s + bs]); b = D.batch(bm, 'cpu'); o = T.forward(m, b, want_cos=False)
            rec = b['rec']; kind = rec[:, C_KIND]; lab = rec[:, C_LAB]
            pred = o['logits'].argmax(1); g = o['gates']
            pred = torch.where(kind == K['CLOSE'], (g[:, 0] > 0).long(), pred)
            pred = torch.where(kind == K['GATHER'], (g[:, 6] > 0).long(), pred)
            pred = torch.where(kind == K['OPEN'], o['open'].argmax(1), pred)
            pred = torch.where(kind == K['REOPEN'], (g[:, T.G_RCHOICE] > 0).long(), pred)
            pred = torch.where(kind == K['POINTC'], (g[:, T.G_PCHOICE] > 0).long(), pred)
            pred = torch.where(kind == K['POINT'], o['point'].argmax(1), pred)
            pred[o['form_idx']] = o['form'].argmax(1)
            keep = (lab >= 0) & torch.isin(kind, torch.tensor([K[k] for k in KN]))
            nt = torch.as_tensor(bm)[b['rmsg']]
            ln = torch.as_tensor(D.msgs[bm, 1] - 1)[b['rmsg']]          # tokens minus </s>
            for k, v in (('kind', kind), ('lab', lab), ('pred', pred), ('xt', rec[:, C_XT]), ('len', ln), ('msg', nt)): out[k].append(v[keep])
    return {k: torch.cat(v).numpy() for k, v in out.items()}


def groups(d):
    kn = {v: k for k, v in K.items()}; kind, lab, pred, xt = d['kind'], d['lab'], d['pred'], d['xt']
    ki = lambda s: KEYS.index(s)
    G = {'all': np.ones(len(kind), bool)}
    for k in KN: G[k] = kind == K[k]
    pl = kind == K['PLACE']
    G['PLACE auxiliary/verb gold'] = pl & np.isin(lab, [ki('auxiliary'), ki('verb')])
    G['PLACE nominal head/dependent gold'] = pl & np.isin(lab, [ki('head'), ki('dependent')]) & (xt == XT.index('nominal'))
    op = kind == K['OPEN']
    G['OPEN gold clause or nominal'] = op & np.isin(lab, [OPEN_LAB.index('clause'), OPEN_LAB.index('nominal')])
    G['OPEN gold none'] = op & (lab == 0)
    G['CLOSE in a nominal'] = (kind == K['CLOSE']) & (xt == XT.index('nominal'))
    G['CLOSE in a clause'] = (kind == K['CLOSE']) & (xt == XT.index('clause'))
    G['FORM of a clause'] = (kind == K['FORM']) & (xt == XT.index('clause'))
    G['FORM of a relation'] = (kind == K['FORM']) & (xt == XT.index('relation'))
    for lo, hi in ((1, 10), (11, 20), (21, 999)):
        G['message %d-%s words' % (lo, hi if hi < 999 else '')] = (d['len'] >= lo) & (d['len'] <= hi)
    return G


def table(base, new):
    G = groups(base); rb = base['pred'] == base['lab']; rn = new['pred'] == new['lab']
    msgs = np.unique(base['msg'])
    def msg_ok(r): ok = np.ones(msgs.max() + 1, bool); np.logical_and.at(ok, base['msg'], r); return ok[msgs]
    mb, mn = msg_ok(rb), msg_ok(rn)
    res = {g: dict(n=int(m.sum()), errors_base=int((~rb & m).sum()), errors_new=int((~rn & m).sum()), fixed=int((~rb & rn & m).sum()),
                   broken=int((rb & ~rn & m).sum())) for g, m in G.items()}
    res['messages with every decision right'] = dict(n=len(msgs), base=int(mb.sum()), new=int(mn.sum()), fixed=int((~mb & mn).sum()), broken=int((mb & ~mn).sum()))
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('run'); ap.add_argument('records'); ap.add_argument('out')
    ap.add_argument('--n', type=int, default=4000); ap.add_argument('--epochs', type=float, default=2); ap.add_argument('--bs', type=int, default=64)
    ap.add_argument('--lr', type=float, default=0.003); ap.add_argument('--decay', type=float, default=0.8); ap.add_argument('--max', type=int, default=0)
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--dev-n', type=int, default=0); ap.add_argument('--seed', type=int, default=1)
    a = ap.parse_args(); torch.set_num_threads(a.threads); torch.manual_seed(a.seed)
    t0 = time.time()
    D = MapData(a.records)
    ck = torch.load(os.path.join(a.run, 'model.pt'), map_location='cpu', weights_only=False)
    devm = np.nonzero(D.msgs[:, 8] == 1)[0]
    if a.dev_n: devm = devm[:a.dev_n]
    trm = np.sort(np.random.default_rng(20261201).permutation(np.nonzero(D.msgs[:, 8] == 0)[0])[:a.n])
    m0 = build(ck, D, False, a.decay, a.max); m = build(ck, D, True, a.decay, a.max)
    # step 0: the flagged model reads exactly as the model without the flag
    b = D.batch(devm[:32], 'cpu')
    with torch.no_grad():
        o0, o1 = T.forward(m0, b, want_cos=False), T.forward(m, b, want_cos=False)
    step0 = {k: float((o0[k] - o1[k]).abs().max()) for k in ('logits', 'gates', 'open', 'form', 'pi')}
    print('step 0 max |difference| (flag off vs on):', step0, flush=True)
    base = decisions(m0, D, devm, a.bs); del m0
    for n_, p_ in m.named_parameters(): p_.requires_grad_(n_ in ('UM', 'UM2'))
    opt = torch.optim.Adam([m.UM, m.UM2], lr=a.lr)
    steps = int(math.ceil(len(trm) / a.bs) * a.epochs); step = 0; log = []
    rng = np.random.default_rng(a.seed); m.train()
    while step < steps:
        order = rng.permutation(trm)
        for s in range(0, len(order), a.bs):
            if step >= steps: break
            b = D.batch(order[s:s + a.bs], 'cpu'); out = T.forward(m, b); N = {}
            L = T.losses(out, b, counts=N); loss = T.total_loss(L, N, True)
            opt.zero_grad(); loss.backward(); opt.step(); step += 1
            if step % 10 == 0 or step == steps:
                line = 'step %d/%d loss %.4f |UM| %.4f %.0fs' % (step, steps, float(loss), float(m.UM.abs().mean()), time.time() - t0)
                print(line, flush=True); log.append(line)
    new = decisions(m, D, devm, a.bs)
    res = dict(args=vars(a), step0_max_abs_difference=step0, train_messages=len(trm), dev_messages=len(devm), steps=steps, log=log[-3:],
               seconds=round(time.time() - t0), table=table(base, new))
    json.dump(res, open(a.out, 'w'), indent=1)
    for g, r in res['table'].items(): print('%-40s %s' % (g, r))


if __name__ == '__main__':
    main()
