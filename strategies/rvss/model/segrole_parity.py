"""Parity test of rVSS --seg-role: what the trainer sees (train.py on the prepared arrays and the stored channel) against
what the reader computes (decode.py Pilot from the text's words and gaps, with the segmenter saved in model.pt).

  python segrole_parity.py --model DIR --set d20f --split fresh-f --src distill20f.jsonl.gz --stations stations.jsonl
         [--limit 200] [--readinput rt.jsonl] [--out result.json]

Three checks, per message of the set (first --limit messages whose channel was made by the reader's segmenter: all of a
dev set; in a training part, the fold-1 texts, which f0 annotated):
  1. input: --readinput holds lib/syntax.mjs readerInput(text) as the strategy computes it today ({text, words, gaps});
     the stored words and gaps must be the same.
  2. channel: the stored channel rows (<set>.<split>.segrole.npy) against the reader's (Pilot.sc.segch on the read-time
     words and gaps): max abs difference (float16 rounding allowed).
  3. scores: under teacher forcing, every gold move's scores of all labels from train.py's model (net.py VSA with the
     arrays' views and the stored channel) against decode.py's (State replayed from the gold moves, read-time channel):
     max abs difference and the best label. The model must have seg > 0 and non-zero TRC / TRA to test the channel
     (make one with --make FROM_DIR SEG_DIR, which draws TRC / TRA seeded and saves the segmenter in model.pt).
"""
import argparse, json, os, sys
import numpy as np
import torch
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ.setdefault('RVSS_TRAIN_DEVICE', 'cpu')
import train as TR                    # noqa: E402
import segrole                        # noqa: E402
from core import State, Stars, seeded  # noqa: E402
from net import VSA                   # noqa: E402
from decode import Pilot              # noqa: E402

L = TR.L


def make(src, segdir, out):
    ck = torch.load(os.path.join(src, 'model.pt'), map_location='cpu', weights_only=False)
    ck['seg_role'] = segrole.load_ck(segdir); ck['args'] = dict(ck['args'], seg=segrole.NOUT, seg_role=os.path.abspath(segdir))
    g = torch.Generator().manual_seed(21); C = ck['state']['K'].shape[0]
    ck['state'] = dict(ck['state'], TRC=torch.randn(segrole.NOUT, C, generator=g) * 2.0,
                       TRA=torch.randn(2, segrole.NOUT, len(ck['labels']), generator=g) * 2.0)
    os.makedirs(out, exist_ok=True); torch.save(ck, os.path.join(out, 'model.pt'))
    print('made', out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True); ap.add_argument('--set', default='d20f'); ap.add_argument('--split', default='fresh-f')
    ap.add_argument('--src', required=True); ap.add_argument('--stations', required=True); ap.add_argument('--limit', type=int, default=200)
    ap.add_argument('--readinput', default=''); ap.add_argument('--out', default=''); ap.add_argument('--make', nargs=2, default=None)
    ap.add_argument('--tol', type=float, default=2e-3)
    a = ap.parse_args(); torch.set_num_threads(4)
    if a.make: make(a.make[0], a.make[1], a.model)
    ck = torch.load(os.path.join(a.model, 'model.pt'), map_location='cpu', weights_only=False)
    assert ck['args'].get('seg') and 'seg_role' in ck, 'the model has no --seg-role channel'
    segdir_sha = __import__('hashlib').sha1(open(ck['args']['seg_role'] + '/tagger.pt', 'rb').read()).hexdigest()
    meta = json.load(open(L + f'{a.set}.{a.split}.segrole.json'))
    assert meta['reader_sha1'] == segdir_sha, 'the channel was made by another reader segmenter'
    # the set's messages and the source rows behind them (text, gaps, moves), in order
    objs = segrole.aligned(a.src, L + a.set, a.split, full=True)
    rows = [(o['text'], o['words'], o['gaps']) for o in objs]
    trained_by_reader = (lambda t: True) if not meta.get('ckpt0') else (lambda t: segrole.CT.fold_of(t) == 1)
    sel = [i for i, (t, _, _) in enumerate(rows) if trained_by_reader(t)][:a.limit]
    # 1. input
    rt = {}
    if a.readinput:
        for line in open(a.readinput):
            o = json.loads(line); rt[o['text']] = o
    in_same = in_diff = 0; diffs = []
    for i in sel:
        t, w, g = rows[i]
        if t not in rt: continue
        if rt[t]['words'] == w and rt[t]['gaps'] == g: in_same += 1
        else: in_diff += 1; diffs.append(t[:120])
    # 2. channel
    TR.SEG = ck['args']['seg_role']
    R = TR.load(a.set, a.split, 0)
    R = TR._reindex(R, np.array(sel))
    P = Pilot(a.model)
    ch_max = 0.0; ch_bad = 0; off = 0
    for k, i in enumerate(sel):
        t, w, g = rows[i]; w_, g_ = (rt[t]['words'], rt[t]['gaps']) if t in rt else (w, g)
        n = len(w); stored = R['crole'][off:off + n].astype(np.float32); off += n
        if w_ != w: ch_bad += 1; continue
        d = float(np.abs(P.sc.segch(w_, g_) - stored).max()) if n else 0.0
        ch_max = max(ch_max, d); ch_bad += d > a.tol
    # 3. scores: train.py's model on the arrays vs decode.py on the replayed states
    TR.load_stations(a.stations)
    labels = list(ck['labels']); set_labels = json.load(open(L + a.set + '.meta.json'))['labels']
    if any(lab not in labels for lab in set_labels): raise SystemExit('the set has labels the model does not know')
    R['ex_label'] = np.array([labels.index(set_labels[x]) for x in R['ex_label']])
    vocab = {}
    for ws in R['words']:
        for x in ws: vocab.setdefault(x, len(vocab))
    atoms = np.unique(np.concatenate([R['term_atom'], R['cterm_atom']]))
    lut = np.zeros(int(atoms.max()) + 1, np.int64); lut[atoms] = np.arange(len(atoms))
    A_ = ck['args']; S = Stars(A_['D'])
    model = VSA(len(labels), A_['D'], A_['C'], A_['P'], torch.as_tensor(np.stack([seeded('rvss-atom-id:%d' % int(x), A_['D']) for x in atoms])),
                torch.as_tensor(np.stack([S.f(x) for x in vocab])), torch.as_tensor(S.phi_s), torch.as_tensor(S.perm),
                sit=A_['sit'], lex=A_['lex'], k2=A_['k2'], hmm=TR.NST if A_['hmm'] else 0, view=A_['view'], rb=A_['rb'], path=A_['path'], seg=A_['seg'])
    missing, unexpected = model.load_state_dict(ck['state'], strict=False)
    assert set(missing) <= {'wordstars', 'atomstars'}, missing
    model.eval()
    D = TR.Data(R, vocab, lambda arr: lut[np.asarray(arr)], torch.device('cpu'))
    sc_max = 0.0; best_same = acts = 0; msg_bad = 0
    with torch.no_grad():
        for k, i in enumerate(sel):
            b = D.batch(torch.tensor([k]))
            kap, _ = model.kinds(b['wid'], b['left'], b['right'], b['post'], b['crole'])
            cr0, cr1 = TR.seg_rows(b)
            lt = model.act_logits(kap, b['ex'], b['part'], b['atom'], b['off'], b['tok'], b['bw'], b['bt'], cr0, cr1).numpy()
            t, w, g = rows[i]; o = objs[i]
            st = TR.STATIONS.get('\u0001'.join(w))
            crole = P.sc.segch(w, g)
            kp = P.sc.kinds(w, P.stations(w, st), crole)
            Sx = State(w, g); bad = False
            for j, m in enumerate(o['moves']):
                bw, bt = Sx.binders(); bw = bw if bw >= 0 else len(w); bt = bt if bt >= 0 else len(w)
                ln = P.sc.act(kp, Sx.view(), bw, bt, None)
                d = float(np.abs(ln - lt[j]).max()); sc_max = max(sc_max, d)
                same = int(np.argmax(ln) == np.argmax(lt[j])); best_same += same; acts += 1
                bad |= d > 0.05 or not same
                Sx.apply(m)
            msg_bad += bad
    seg_mag = float(np.abs(np.concatenate([TR.seg_rows(D.batch(torch.tensor([k])))[0].numpy() for k in range(min(20, len(sel)))]) @ ck['state']['TRA'][0].numpy()).mean())
    res = dict(model=a.model, set=f'{a.set}.{a.split}', messages=len(sel),
               input=dict(compared=in_same + in_diff, same=in_same, differ=in_diff, examples=diffs[:5]),
               channel=dict(max_abs_diff=round(ch_max, 6), over_tol=ch_bad, tol=a.tol),
               scores=dict(acts=acts, max_abs_diff=round(sc_max, 5), same_best_label=best_same, messages_off=msg_bad,
                           mean_abs_seg_term=round(seg_mag, 3)))
    print(json.dumps(res, indent=1))
    if a.out: json.dump(res, open(a.out, 'w'), indent=1)
    ok = in_diff == 0 and ch_bad == 0 and msg_bad == 0
    print('PARITY', 'OK' if ok else 'FAILED')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
