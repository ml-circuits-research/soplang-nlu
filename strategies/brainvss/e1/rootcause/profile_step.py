"""brainVSS E1: the time and memory of one training step, by part, and the exactness check of speed changes (SPEED.md).

Builds the model as train.py does (--holder --stack --rp --mwire, records v6, --init e1l-k4 with the reopen/point outputs
added fresh), takes fixed batches of training messages (seeded), and
  profile  times one step (forward by part, backward, optimiser), exclusive times per part (route inside stack_gates is
           counted under "route (votes)"), and sums the bytes of the tensors autograd saves for the backward pass per
           part (the activation memory that grows with the batch);
  dump     writes every loss part and the gradient of every parameter on the fixed batches (to compare two code versions);
  compare  compares two dumps: largest absolute difference of each loss part and the largest relative gradient difference.

  python profile_step.py profile|dump <out.json|out.pt> [--bs 16] [--nbatch 3] [--threads 4] [--repeat 3] [train.py model flags]
  python profile_step.py tf <out.json> --init <run> [--limit 300] [flags]   the teacher-forced table (train.evaluate) of the first
           messages of --train (default the v6 dev records: small enough to load beside a training run)
  python profile_step.py compare <a.pt> <b.pt>
The model flags (--starread, --fast-*) are passed to E1 as train.py would. CPU only (CUDA_VISIBLE_DEVICES="")."""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, collections, json, math, os, sys, time
os.environ.setdefault('CUDA_VISIBLE_DEVICES', '')
import numpy as np, torch
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
import train as T
from model import E1, Data, word_stars, gap_stars, NG, NG_RP

ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'; E = LOCAL_DATA + '/brainvss/e1'


def build(a):
    TR = Data(a.train)
    vocab = {w: i for i, w in enumerate(TR.vocab)}; gvoc = {g: i for i, g in enumerate(TR.gvocab)}
    for w in json.load(open(a.eval + '.vocab.json')): vocab.setdefault(w, len(vocab))
    for g in json.load(open(a.eval + '.gaps.json')): gvoc.setdefault(g, len(gvoc))
    W = torch.as_tensor(word_stars(list(vocab), a.D)); G = torch.as_tensor(gap_stars(list(gvoc), a.D))
    torch.manual_seed(a.seed)
    kw = {k: getattr(a, k) for k in model_flags(a)}
    model = E1(a.D, W, G, M=a.M, beacon_raw=True, holder=True, stack=True, rp=True, starread=a.starread, **kw)
    sd = torch.load(os.path.join(a.init, 'model.pt'), map_location='cpu', weights_only=False)['state']
    own = model.state_dict()
    for k_, v_ in list(sd.items()):     # train.py --rp from a model without it
        if k_ in own and own[k_].dim() == v_.dim() and own[k_].shape != v_.shape:
            dims = [d for d in range(v_.dim()) if own[k_].shape[d] != v_.shape[d]]
            if len(dims) == 1 and v_.shape[dims[0]] == NG and own[k_].shape[dims[0]] == NG_RP:
                nv = own[k_].clone(); nv.narrow(dims[0], 0, NG).copy_(v_)
                if k_ == 'gl.bias': nv[NG:] = -4.0
                sd[k_] = nv
    sd = {k: v for k, v in sd.items() if k in own and own[k].shape == v.shape and k not in ('W', 'G')}
    model.load_state_dict(sd, strict=False)
    trainset = np.nonzero(TR.msgs[:, 8] == 0)[0]
    rng = np.random.default_rng(20261130)
    batches = [rng.choice(trainset, a.bs, replace=False) for _ in range(a.nbatch)]
    return TR, model, batches


def model_flags(a):
    return [k for k in vars(a) if k.startswith('fast_') or k == 'starread_lin']


class Prof:
    """exclusive wall time and saved-for-backward bytes per labelled part"""
    def __init__(self):
        self.t = collections.Counter(); self.mem = collections.Counter(); self.stack = ['other']; self.seen = set()
    def wrap(self, obj, name, label):
        f = getattr(obj, name); P = self
        def g(*x, **y):
            lab = label(*x, **y) if callable(label) else label
            P.stack.append(lab); t0 = time.perf_counter()
            try: return f(*x, **y)
            finally:
                dt = time.perf_counter() - t0; P.t[lab] += dt; P.stack.pop()
                if len(P.stack) > 0: P.t[P.stack[-1]] -= dt          # exclusive time
        setattr(obj, name, g)
    def pack(self, x):
        try: key = (x.untyped_storage().data_ptr(), x.untyped_storage().nbytes())
        except Exception: key = None
        if key is not None and key not in self.seen:
            self.seen.add(key); self.mem[self.stack[-1]] += x.untyped_storage().nbytes()
        return x


def profile(a):
    TR, model, batches = build(a)
    P = Prof()
    route = model.route
    def route_label(c): return 'route (votes in stack_gates)' if P.stack[-1] == 'stack_gates' else 'route'
    for nm in ('kinds', 'child_kinds', 'resolve', 'route', 'stack_gates', 'star_gates', 'summary'):
        if hasattr(model, nm): P.wrap(model, nm, nm if nm != 'route' else route_label)
    for nm in ('G1', 'G2'): P.wrap(getattr(model, nm), 'forward', 'pair memories G1, G2')
    for nm in ('G3', 'G4', 'G5'): P.wrap(getattr(model, nm), 'forward', 'stack memories G3-G5')
    P.wrap(T, 'compile_star', 'compile_star (no grad)')
    P.wrap(TR, 'batch', 'data batching (Data.batch)')
    opt = torch.optim.Adam(model.parameters(), lr=1e-9)
    hwm = lambda: int(next(l for l in open('/proc/self/status') if l.startswith('VmHWM')).split()[1]) / 2**20   # peak resident GB
    for ms in batches: TR.batch(ms, 'cpu')
    hwm0 = hwm(); rows = []
    for rep in range(a.repeat):
        for bi, ms in enumerate(batches):
            P.t.clear(); P.mem.clear(); P.seen.clear()
            t0 = time.perf_counter()
            b = TR.batch(ms, 'cpu')
            with torch.autograd.graph.saved_tensors_hooks(P.pack, lambda x: x):
                tf = time.perf_counter(); out = T.forward(model, b); L = T.losses(out, b); loss = sum(L.values()); tf = time.perf_counter() - tf
            tb = time.perf_counter(); opt.zero_grad(); loss.backward(); tb = time.perf_counter() - tb
            to = time.perf_counter(); opt.step(); to = time.perf_counter() - to
            t = dict(P.t); t['backward'] = tb; t['optimiser'] = to; t['forward total'] = tf; t['step total'] = time.perf_counter() - t0
            t['cosine, gates rest and losses (forward rest)'] = tf - sum(v for k, v in P.t.items() if k not in ('data batching (Data.batch)', 'other'))
            t.pop('other', None)
            rows.append({'batch': bi, 'rep': rep, 'records': int(len(b['rec'])), 'gate records': int(out['c']['gate'].sum()),
                         'rows': int(len(b['y'])), 'wires': int(len(b['wt'])), 'tokens': int(len(b['wid'])),
                         'time s': {k: round(v, 4) for k, v in t.items()}, 'saved for backward MB': {k: round(v / 2**20, 1) for k, v in P.mem.items()},
                         'loss': {k: float(v) for k, v in L.items()}})
            print(json.dumps(rows[-1]), flush=True)
    last = rows[-a.nbatch:] if a.repeat > 1 else rows
    agg = collections.Counter(); mem = collections.Counter()
    for r in last:
        agg.update(r['time s']); mem.update(r['saved for backward MB'])
    n = len(last)
    res = {'peak resident GB before the steps': round(hwm0, 2), 'peak resident GB after': round(hwm(), 2), 'bs': a.bs, 'threads': a.threads, 'flags': {k: getattr(a, k) for k in model_flags(a)},
           'mean time s (last repeat)': {k: round(v / n, 4) for k, v in sorted(agg.items(), key=lambda x: -x[1])},
           'mean saved MB': {k: round(v / n, 1) for k, v in sorted(mem.items(), key=lambda x: -x[1])},
           'mean records': sum(r['records'] for r in last) / n, 'mean gate records': sum(r['gate records'] for r in last) / n, 'rows': rows}
    json.dump(res, open(a.out, 'w'), indent=1)
    print(json.dumps({k: v for k, v in res.items() if k != 'rows'}, indent=1))


def dump(a):
    TR, model, batches = build(a)
    if a.jitter:        # the float noise floor: every parameter moved by about one float32 rounding (relative a.jitter)
        g_ = torch.Generator().manual_seed(5)
        with torch.no_grad():
            for p_ in model.parameters(): p_.mul_(1 + a.jitter * torch.randn(p_.shape, generator=g_))
    res = []
    for ms in batches:
        b = TR.batch(ms, 'cpu'); model.zero_grad()
        out = T.forward(model, b); L = T.losses(out, b); sum(L.values()).backward()
        res.append({'loss': {k: float(v) for k, v in L.items()}, 'grad': {n: p.grad.detach().clone() for n, p in model.named_parameters() if p.grad is not None}})
    torch.save(res, a.out); print([r['loss'] for r in res])


def tf(a):
    TR, model, _ = build(a)
    res = T.evaluate(model, TR, 'cpu', limit=a.limit)
    json.dump(res, open(a.out, 'w'), indent=1); print(res['messages with every move right'])


def compare(fa, fb):
    """largest loss-part difference; per parameter tensor the relative gradient difference |g1 - g2| / |g1| (norms over
    the tensor and the batches), the five largest, and the same over all parameters at once"""
    A, B = torch.load(fa, weights_only=False), torch.load(fb, weights_only=False)
    worst_loss = 0.0; num = collections.Counter(); den = collections.Counter()
    for x, y in zip(A, B):
        assert set(x['loss']) == set(y['loss']), (x['loss'].keys(), y['loss'].keys())
        for k in x['loss']: worst_loss = max(worst_loss, abs(x['loss'][k] - y['loss'][k]))
        for n in set(x['grad']) | set(y['grad']):
            g1 = x['grad'].get(n); g2 = y['grad'].get(n)
            if g1 is None: g1 = torch.zeros_like(g2)
            if g2 is None: g2 = torch.zeros_like(g1)
            num[n] += float((g1 - g2).abs().pow(2).sum()); den[n] += float(g1.abs().pow(2).sum())
    rel = {n: math.sqrt(num[n] / max(den[n], 1e-30)) for n in num}
    top = sorted(rel.items(), key=lambda x: -x[1])[:5]
    res = {'largest loss-part difference': worst_loss, 'all parameters: |g1 - g2| / |g1|': math.sqrt(sum(num.values()) / sum(den.values())),
           'largest per tensor': [(n, float('%.3g' % r)) for n, r in top]}
    print(json.dumps(res))
    return res


def main():
    if sys.argv[1] == 'compare': compare(sys.argv[2], sys.argv[3]); return
    ap = argparse.ArgumentParser()
    ap.add_argument('mode'); ap.add_argument('out')
    ap.add_argument('--train', default=E + '/v6/dev'); ap.add_argument('--eval', default=E + '/v6/dev'); ap.add_argument('--init', default=E + '/runs/e1l-k4')
    ap.add_argument('--bs', type=int, default=16); ap.add_argument('--nbatch', type=int, default=3); ap.add_argument('--repeat', type=int, default=2)
    ap.add_argument('--threads', type=int, default=4); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--limit', type=int, default=300)
    ap.add_argument('--D', type=int, default=1024); ap.add_argument('--M', type=int, default=256); ap.add_argument('--starread', type=int, default=0); ap.add_argument('--jitter', type=float, default=0)
    a, rest = ap.parse_known_args()
    for f in rest:          # --fast-* flags of model.E1 (SPEED.md), all boolean
        assert f.startswith('--fast-') or f.startswith('--starread'), f
        setattr(a, f[2:].replace('-', '_'), True)
    torch.set_num_threads(a.threads)
    {'profile': profile, 'dump': dump, 'tf': tf}[a.mode](a)


if __name__ == '__main__':
    main()
