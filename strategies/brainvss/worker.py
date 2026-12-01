"""brainVSS worker for the library strategy (index.mjs): loads the E1 reader once (e1/decode.py Reader) and answers one
JSON line per request on stdin with one JSON line on stdout.

  python worker.py --model <dir> [--device cpu] [--valid-rules 1]

Request:  {id, words, gaps, stations, greedy: true, beam: 8, nbest: 8, branch: 4, greedyBranch: 3}
          words and gaps as strategies/rvss/model/io.mjs input(); stations: per word [[station, p], ...] from
          lib/stations.mjs (the same numbers as a stations .jsonl file). beam 0: no beam decode.
Answer:   {id, greedy: {moves, logp} | {error}, nbest: [{moves, logp}, ...] | null, nbestError, ms_greedy, ms_beam}

The two decodes are the ones of the official benchmark (.local-data/official/2026-11-30-official-1): greedy as
decode-v8a-ls.sh (decode.py --beam 1 --end-open --valid-rules 1, branch 3 by default) and the n-best as
decode-v8alsnb.sh (--beam 8 --nbest 8 --branch 4 --end-open --valid-rules 1). The moves become circuits on the JS side
(oracle2.mjs replay, as e1/write.mjs). The reader runs on the CPU only, one thread.
"""
import json, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'e1'))


def main():
    a = sys.argv[1:]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    model, device, valid = opt('--model', None), opt('--device', 'cpu'), int(opt('--valid-rules', '1'))
    if device != 'cpu': raise SystemExit('brainvss worker: only the CPU is supported (device %r)' % device)
    from decode import Reader
    from context import set_valid
    t = time.time()
    R = Reader(model, 1)
    R.branch_atoms = False; R.relax_head = False; R.rekey_head = False; R.end_open = True     # decode.py --end-open
    if valid: set_valid(valid)                                                             # decode.py --valid-rules
    if R.parity2: R.end_open = True
    print(json.dumps({'ready': True, 'device': 'cpu', 'model': model, 'ms_load': round((time.time() - t) * 1000)}), flush=True)
    for line in sys.stdin:
        req = json.loads(line); out = {'id': req.get('id')}
        words, gaps, post = req['words'], req['gaps'], req.get('stations')
        try:
            if req.get('greedy', True):
                t = time.time(); R.branch_lim = float(req.get('greedyBranch', 3.0))
                try:
                    H = R.read(words, gaps, post, 1)[0]
                    out['greedy'] = {'moves': H.moves, 'logp': round(H.logp, 3)}
                except Exception as e:
                    out['greedy'] = {'error': type(e).__name__ + ': ' + str(e)[:200]}
                out['ms_greedy'] = round((time.time() - t) * 1000, 1)
            beam = int(req.get('beam', 0))
            if beam > 1:
                t = time.time(); R.branch_lim = float(req.get('branch', 4.0)); nmax = int(req.get('nbest', 8))
                try:
                    seen, nb = set(), []
                    for F in R.read(words, gaps, post, beam):      # as decode.py main --nbest: distinct circuits, best first
                        sg = R.signature(F.S)
                        if sg in seen: continue
                        seen.add(sg); nb.append({'moves': F.moves, 'logp': round(F.logp, 3)})
                        if len(nb) >= nmax: break
                    out['nbest'] = nb
                except Exception as e:
                    out['nbest'] = None; out['nbestError'] = type(e).__name__ + ': ' + str(e)[:200]
                out['ms_beam'] = round((time.time() - t) * 1000, 1)
        except Exception as e:
            out['error'] = type(e).__name__ + ': ' + str(e)[:200]
        print(json.dumps(out), flush=True)


if __name__ == '__main__':
    main()
