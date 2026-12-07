"""brainVSS E1 --kind-attn: the checks before any GPU time (RUNS.md, "Learned whole-message context").

1. step 0: a model started from <run> with --kind-attn N (KAo zero) reads exactly as <run> (train.forward on every message
   of the records: key logits, gates, open, forms, first-level kinds pi and kind stars kap; max |difference|);
2. --par <dir>: writes <run> + --kind-attn N with random non-zero KAo, KAr (and the seeded KAq, KAk) as a model for
   rootcause/parity_check.py (so the parity test runs with the attention really changing the kinds);
3. the CPU time of model.kinds() on the first 128 messages (one run of 128 messages, as a training batch), flag off and on.

  python kindattn_check.py <run> <records prefix (eval records, e.g. parity/v8/dev200)> <out.json> [--heads 4] [--dk 16]
                           [--passes 1] [--par <dir>] [--scale 0.5] [--threads 4] [--reps 5]
CPU only."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, json, os, sys, time
os.environ['CUDA_VISIBLE_DEVICES'] = ''
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE)
import train as T
from model import E1, Data, word_stars, gap_stars


def build(ck, rec, heads, dk, passes):
    """the model of ck on records rec in the model's vocabulary extended by the records' (as parity_check.py builds it)"""
    a = ck['args']
    vocab = {w: i for i, w in enumerate(ck['words'])}; gvoc = {g: i for i, g in enumerate(ck['gaps'])}
    for w in json.load(open(rec + '.vocab.json')): vocab.setdefault(w, len(vocab))
    for g in json.load(open(rec + '.gaps.json')): gvoc.setdefault(g, len(gvoc))
    EV = Data(rec, vocab, gvoc); W = torch.as_tensor(word_stars(list(vocab), a['D'])); G = torch.as_tensor(gap_stars(list(gvoc), a['D']))
    m = E1(a['D'], W, G, M=a['M'], beacon_raw=not a.get('beacon_phase', False), holder=a.get('holder', False), stack=a.get('stack', False),
           coord=a.get('coord', False), gm=a.get('gm', 0), pairlin=a.get('pairlin', False), rp=a.get('rp', False), starread=a.get('starread', 0),
           fast_real=True, fast_votes=True, starread_lin=a.get('starread_lin', False), look_lex=a.get('look_lex', False),
           C=a.get('C', 64), C2=a.get('C2', 64), CK=a.get('CK', 64), lex_rows=a.get('lex_rows', 0), kind_rows=a.get('kind_rows', 0),
           no_stations=a.get('no_stations', False), msg_star=a.get('msg_star', False), msg_decay=a.get('msg_star_decay', 0.8),
           msg_max=a.get('msg_star_max', 0), kind_attn=heads, kind_attn_dk=dk, kind_attn_passes=passes)
    sd = {k: v for k, v in ck['state'].items() if k not in ('W', 'G', 'DV')}
    for k, n_ in (('lexrow', 'lex_rows'), ('kindrow', 'kind_rows')):
        if k in sd: r_ = torch.full((W.shape[0],), a[n_], dtype=torch.long); r_[:len(sd[k])] = sd[k]; sd[k] = r_
    r = m.load_state_dict(sd, strict=False)
    assert set(r.missing_keys) <= {'W', 'G', 'KAq', 'KAk', 'KAr', 'KAo'} and not r.unexpected_keys, (r.missing_keys, r.unexpected_keys)
    m.eval()
    return m, EV


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('run'); ap.add_argument('records'); ap.add_argument('out')
    ap.add_argument('--heads', type=int, default=4); ap.add_argument('--dk', type=int, default=16); ap.add_argument('--passes', type=int, default=1)
    ap.add_argument('--par', default=''); ap.add_argument('--scale', type=float, default=0.5)
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--reps', type=int, default=5)
    a = ap.parse_args(); torch.set_num_threads(a.threads)
    ck = torch.load(os.path.join(a.run, 'model.pt'), map_location='cpu', weights_only=False)
    m0, EV = build(ck, a.records, 0, a.dk, a.passes); m1, _ = build(ck, a.records, a.heads, a.dk, a.passes)
    size = sum(p.numel() for n, p in m1.named_parameters() if n.startswith('KA'))
    res = dict(args=vars(a), learned_numbers=size, learned_mb=round(size * 4 / 2 ** 20, 3))
    # 1. step 0
    diff = {k: 0.0 for k in ('logits', 'gates', 'open', 'form', 'pi', 'kap')}
    with torch.no_grad():
        for s in range(0, EV.n, 50):
            b = EV.batch(np.arange(s, min(s + 50, EV.n)), 'cpu')
            o0, o1 = T.forward(m0, b, want_cos=False), T.forward(m1, b, want_cos=False)
            k0 = m0.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])[0]
            k1 = m1.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])[0]
            for k in ('logits', 'gates', 'open', 'form', 'pi'): diff[k] = max(diff[k], float((o0[k] - o1[k]).abs().max()) if o0[k].numel() else 0.0)
            diff['kap'] = max(diff['kap'], float((k0 - k1).abs().max()))
    res['step0_max_abs_difference'] = diff; print('step 0 max |difference| (flag off vs on, KAo zero):', diff, flush=True)
    # 2. timing of kinds() on 128 messages, as one training batch
    b = EV.batch(np.arange(min(128, EV.n)), 'cpu'); tm = {}
    for name, m in (('off', m0), ('on', m1)):
        with torch.no_grad():
            m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
            t0 = time.time()
            for _ in range(a.reps): m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
            tm[name + '_forward_s'] = round((time.time() - t0) / a.reps, 4)
        t0 = time.time()
        for _ in range(a.reps):
            kap, pi = m.kinds(b['wid'], b['left'], b['right'], b['post'], b['gb'], b['ga'])
            (kap.abs().sum() + pi.sum()).backward()
        tm[name + '_forward_backward_s'] = round((time.time() - t0) / a.reps, 4); m.zero_grad()
    tm['tokens'] = int(len(b['wid'])); tm['messages'] = int(min(128, EV.n))
    res['kinds_time_cpu'] = tm; print('kinds() time:', tm, flush=True)
    # 3. a parity model with random non-zero tables
    if a.par:
        g = torch.Generator().manual_seed(1)
        with torch.no_grad():
            m1.KAo.copy_(torch.randn(m1.KAo.shape, generator=g) * a.scale); m1.KAr.copy_(torch.randn(m1.KAr.shape, generator=g))
            b = EV.batch(np.arange(min(50, EV.n)), 'cpu')
            o0, o1 = T.forward(m0, b, want_cos=False), T.forward(m1, b, want_cos=False)
            moved = {k: round(float((o0[k] - o1[k]).abs().max()), 4) for k in ('logits', 'gates', 'open', 'pi')}
            moved['argmax pi changed'] = round(float((o0['pi'].argmax(1) != o1['pi'].argmax(1)).float().mean()), 4)
        res['par_model_moves'] = moved; print('random tables move the outputs by:', moved, flush=True)
        os.makedirs(a.par, exist_ok=True)
        st = dict(ck['state']); st.update({k: v.detach().clone() for k, v in m1.state_dict().items() if k.startswith('KA')})
        args = dict(ck['args']); args.update(kind_attn=a.heads, kind_attn_dk=a.dk, kind_attn_passes=a.passes)
        ck2 = dict(ck); ck2['state'] = st; ck2['args'] = args
        torch.save(ck2, os.path.join(a.par, 'model.pt'))
    json.dump(res, open(a.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
