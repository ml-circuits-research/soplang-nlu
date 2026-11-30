"""brainVSS E1v2: the teacher-forced close errors of a model on the dev split in three groups, and the messages with every
decision right on a footing common to records v4 and v6. Runs train.py's own main() in --eval-only mode (as tfeval.py)
and wraps train.evaluate; the result goes to <out>/closegroups.json.

Close groups (CLOSE records; a record is after the last word when its word position is at or past the message's words):
  inside, first     inside the text, the first close decision at the word
  inside, later     inside the text, a close decision after a close at the same word (the previous CLOSE record of the
                    message, same word, closed)
  after last word   the closes asked after the last word (v6 only: --parity2 asks them where a coordination could open)
Each: missed (the label closes, the gate stays), premature (the label stays, the gate closes), total, out of n.

Common footing: a message counts when every decision record (PLACE, CHILD, CLAIM, CLOSE, OPEN, FORM, GATHER, CONJ) with a
label is right, leaving out the records after the last word and the reopen/point records (they exist only in v6). The
same count with every record kept is printed beside it (close to train.py's move-based count).
  python closegroups.py <E1 code dir> <train.py args: --train ... --eval ... --out <run dir> --eval-only --init <model> ...>"""
import json, os, sys

code = sys.argv[1]; sys.argv = ['train.py'] + sys.argv[2:]
sys.path.insert(0, code)
import numpy as np                            # noqa: E402
import torch                                  # noqa: E402
import train as T                             # noqa: E402

_parse = T.argparse.ArgumentParser.parse_args
ARGS = {}


def parse_args(self, *x, **y):
    a = _parse(self, *x, **y); ARGS['a'] = a; return a


def evaluate(model, D, dev, bs=256, limit=0):
    K = T.K; n = D.n
    G = {g: dict(missed=0, premature=0, n_close=0, n_stay=0) for g in ('inside, first', 'inside, later', 'after last word')}
    dist = {}; ok_all = ok_common = nmsg = 0
    kinds = [K[k] for k in ('PLACE', 'CHILD', 'CLAIM', 'CLOSE', 'OPEN', 'FORM', 'GATHER', 'CONJ')]
    rpk = [K[k] for k in ('REOPEN', 'POINT', 'POINTC') if k in K]
    model.eval()
    with torch.no_grad():
        for s in range(0, n, bs):
            idx = np.arange(s, min(n, s + bs))
            b = D.batch(idx, dev, evals=True)
            out = T.forward(model, b); right = T.record_right(out, b)
            M = D.D.msgs[np.sort(D.ms[idx])]; nt = M[:, 1]
            tb = torch.as_tensor(np.concatenate([[0], np.cumsum(nt)[:-1]]), device=right.device)
            ntt = torch.as_tensor(nt, device=right.device)
            rec = b['rec']; kind = rec[:, T.C_KIND]; lab = rec[:, T.C_LAB]; msg = b['rmsg']
            pos = rec[:, T.C_CUR] - tb[msg]
            nw = ntt[msg] - 1                       # words (the last token is the pseudo-word </s>)
            end = pos >= nw
            ci = torch.nonzero(kind == K['CLOSE'])[:, 0]
            for v in (pos[ci] - nw[ci]).tolist(): dist[v] = dist.get(v, 0) + 1
            later = torch.zeros(len(ci), dtype=torch.bool, device=ci.device)
            if len(ci) > 1:
                later[1:] = (msg[ci[1:]] == msg[ci[:-1]]) & (rec[ci[1:], T.C_CUR] == rec[ci[:-1], T.C_CUR]) & (lab[ci[:-1]] == 1)
            for g, m in (('inside, first', ~end[ci] & ~later), ('inside, later', ~end[ci] & later), ('after last word', end[ci])):
                l = lab[ci]; r = right[ci]
                G[g]['missed'] += int((m & (l == 1) & ~r).sum()); G[g]['premature'] += int((m & (l == 0) & ~r).sum())
                G[g]['n_close'] += int((m & (l == 1)).sum()); G[g]['n_stay'] += int((m & (l == 0)).sum())
            dec = torch.zeros_like(kind, dtype=torch.bool)
            for k in kinds + rpk: dec |= kind == k
            dec &= lab >= 0
            common = dec & ~end
            for k in rpk: common &= kind != k
            wa = torch.zeros(b['nmsg'], device=right.device).index_add(0, msg, (dec & ~right).float())
            wc = torch.zeros(b['nmsg'], device=right.device).index_add(0, msg, (common & ~right).float())
            ok_all += int((wa == 0).sum()); ok_common += int((wc == 0).sum()); nmsg += b['nmsg']
    model.train()
    for g in G.values(): g['total'] = g['missed'] + g['premature']
    res = {'close groups': G, 'close records: word position minus words': {str(k): v for k, v in sorted(dist.items()) if k >= -1},
           'messages': nmsg, 'messages with every decision right (all records)': ok_all,
           'messages with every decision right (common footing: no record after the last word, no reopen/point)': ok_common}
    a = ARGS['a']
    json.dump(res, open(os.path.join(a.out, 'closegroups.json'), 'w'), indent=1)
    print(json.dumps(res, indent=1), flush=True)
    return {'records': {}, 'messages with every move right': {'right': ok_common, 'n': nmsg}}


T.argparse.ArgumentParser.parse_args = parse_args
T.evaluate = evaluate
T.main()
