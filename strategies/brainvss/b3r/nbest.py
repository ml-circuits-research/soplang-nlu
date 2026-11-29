"""brainVSS B3r: the rVSS pilot's n-best. rVSS's decode.py (strategies/rvss/model/decode.py, imported, not changed)
returns only the best hypothesis of its beam; this subclass of its Pilot keeps every finished hypothesis of the final
beam with its summed log-probability, so that a beam widened to K gives up to K circuits (as moves; b3r/candidates.mjs
writes them with oracle2's replay).

  python nbest.py <model dir> <in.jsonl> <out.jsonl> [--beam 10] [--workers 3] [--stations a.jsonl,b.jsonl]
in: lines {id, text, words, gaps}; out: lines {id, text, nbest: [{moves, lp, n_moves}], error, ms}
"""
import json, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1'); os.environ.setdefault('CUDA_VISIBLE_DEVICES', '')
RVSS = '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model'
sys.path.insert(0, RVSS)
import numpy as np
import decode as D

STATIONS = None


class NBestPilot(D.Pilot):
    def stations(self, words, given=None):
        if given is None and STATIONS:
            if not hasattr(self, '_st'):
                self._st = {}
                for f in STATIONS.split(','):
                    for line in open(f):
                        o = json.loads(line); self._st[o['key']] = o['post']
        return super().stations(words, given)

    def nbest(self, words, gaps, beam=10):
        """decode.py Pilot.read without fit or sync, returning every hypothesis of the final beam (best first)"""
        n = len(words)
        kap = self.sc.kinds(words, self.stations(words) if getattr(self.sc, 'hmm', False) else None)
        NT = n
        beam_ = [(0.0, D.State(words, gaps), [], 0)]
        steps = 0; forced = [0]
        while True:
            if all(b[1].done() for b in beam_): break
            steps += 1
            if steps > 10 * n + 40: raise RuntimeError('too many moves')
            nxt = []
            for sc0, S, mv, h in beam_:
                if S.done(): nxt.append((sc0, S, mv, h)); continue
                for lp, m, h2 in self.expand(S, kap, NT, h, k=1 if beam == 1 else 3, forced=forced):
                    S2 = S if beam == 1 else S.clone()
                    S2.apply(m)
                    if beam > 1 and S2.since_place > 12 and len(nxt) + len(beam_) > 1: continue
                    nxt.append((sc0 + lp, S2, mv + [m], h2))
            if not nxt: raise RuntimeError('no legal move')
            nxt.sort(key=lambda b: -b[0]); beam_ = nxt[:beam]
        beam_.sort(key=lambda b: -b[0])
        return [{'moves': mv, 'lp': round(float(sc), 4), 'n_moves': len(mv)} for sc, S, mv, h in beam_]


def run_chunk(args):
    md, lines, beam, stations = args
    global STATIONS; STATIONS = stations
    P = NBestPilot(md); out = []
    for o in lines:
        t0 = time.perf_counter()
        try: r = {'nbest': P.nbest(o['words'], o['gaps'], beam), 'error': None}
        except Exception as e: r = {'nbest': [], 'error': 'no circuit: ' + str(e)[:100]}
        r['ms'] = round((time.perf_counter() - t0) * 1000, 2)
        out.append({'id': o.get('id'), 'text': o['text'], **r})
    return out


def main():
    md, src, dst = sys.argv[1:4]; a = sys.argv[4:]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    beam, workers, stations = int(opt('--beam', 10)), int(opt('--workers', 3)), opt('--stations', None)
    lines = [json.loads(l) for l in open(src)]
    chunks = [(md, lines[i:i + 50], beam, stations) for i in range(0, len(lines), 50)]
    from multiprocessing import Pool
    t0 = time.time()
    with Pool(workers) as pool: res = [r for part in pool.imap(run_chunk, chunks) for r in part]
    with open(dst, 'w') as f:
        for r in res: f.write(json.dumps(r, default=D._plain) + '\n')
    print(len(res), 'messages', f'{time.time() - t0:.0f}s', 'errors', sum(1 for r in res if r['error']),
          'mean hypotheses', round(float(np.mean([len(r['nbest']) for r in res])), 2), 'median ms', np.median([r['ms'] for r in res]))


if __name__ == '__main__':
    main()
