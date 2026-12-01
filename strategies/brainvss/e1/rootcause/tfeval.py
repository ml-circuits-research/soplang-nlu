"""brainVSS E1v2: the teacher-forced dev table of a model plus its mean losses on the dev split, without changing train.py.
It runs train.py's own main() in --eval-only mode and wraps train.evaluate so that, on the same dev batches, the training
losses (train.losses, the same terms and weights as in training) are averaged over batches and stored in the result under
'dev split loss (teacher forcing)'. A non-finite total is reported as such (the step-zero check of E1V2.md).
  python tfeval.py <E1 code dir (a snapshot)> <train.py args: --train ... --eval ... --out <run> --eval-only --init <run> ...>"""
import math, os, sys

code = sys.argv[1]; sys.argv = ['train.py'] + sys.argv[2:]
sys.path.insert(0, code)
import torch                                  # noqa: E402
import train as T                             # noqa: E402

_evaluate = T.evaluate


def evaluate(model, D, dev, bs=256, limit=0):
    res = _evaluate(model, D, dev, bs, limit)
    a = sys.modules['__main__'].ARGS
    n = D.n if not limit else min(D.n, limit); tot = {}; nb = 0
    model.eval()
    with torch.no_grad():
        for s in range(0, n, bs):
            b = D.batch(T.np.arange(s, min(n, s + bs)), dev, evals=True)
            L = T.losses(T.forward(model, b), b, a.no_gate_loss, a.joint, a.joint_norm, a.one_softmax,
                         **({'skip_forbidden': True} if getattr(a, 'skip_forbidden', False) else {}))
            for k, v in L.items(): tot[k] = tot.get(k, 0.0) + float(v)
            nb += 1
    model.train()
    mean = {k: v / max(1, nb) for k, v in tot.items()}
    total = sum(mean.values())
    res['loss'] = {'total': total if math.isfinite(total) else str(total), 'finite': math.isfinite(total),
                   **{k: round(v, 5) if math.isfinite(v) else str(v) for k, v in mean.items()}}
    print('dev split loss:', res['loss'], flush=True)
    return res


_parse = T.argparse.ArgumentParser.parse_args


def parse_args(self, *x, **y):
    a = _parse(self, *x, **y); sys.modules['__main__'].ARGS = a; return a


T.argparse.ArgumentParser.parse_args = parse_args
T.evaluate = evaluate
T.main()
