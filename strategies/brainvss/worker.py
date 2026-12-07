"""brainVSS worker for the library strategy (index.mjs): loads the E1 reader once (e1/decode.py Reader) and answers one
JSON line per request on stdin with one JSON line on stdout.

  python worker.py --model <dir> [--device cpu] [--valid-rules 1] [--fast 1]

Request:  {id, words, gaps, stations, greedy: true, beam: 8, nbest: 8, branch: 4, greedyBranch: 3}
          words and gaps as strategies/rvss/model/io.mjs input(); stations: per word [[station, p], ...] from
          lib/stations.mjs (the same numbers as a stations .jsonl file). beam 0: no beam decode.
Answer:   {id, greedy: {moves, logp} | {error}, nbest: [{moves, logp}, ...] | null, nbestError, ms_greedy, ms_beam}

Ranking request: {id, stars: [{tree, beamScores}, ...]} -> {id, cosines}.
Forced request:  {id, words, gaps, stations, force: [moves, ...], beam: 8} -> {id, forced: [logp | null, ...], ms_force}: the
          log probability of each given reading (oracle2.mjs derive moves) when the reader is held to it (decode.py
          Reader.oracle, as rootcause/parity_check.py --forced); null when the reader's loop cannot reach it.
Hints:    a reading request with hints: true answers also {hints: {words, act, person, ref}} (per word, the semantic-goal
          hint heads of syntacticSegmenter read from the same encoder pass as the word-role channel; the worker must be
          started with SOP_NLU_SEGMENTER_HINTS=<hints.pt>; strategies/syntactic-segmenter/hints.py).
Segmenter request: {id, seg: {words, gaps, labels: [per candidate labels.mjs wordLabels or null]}, segmenter: dir}
          -> {id, segScores: [{segTag, segStart, segNp, segSlot, segTie, segOk}, ...]} (seg_scores.py; the
          syntacticSegmenter checkpoint <dir>/tagger.pt is loaded once).
The trees are canonical valid circuits from the JS replay of the same message.

The two decodes are the ones of the official benchmark ($SOP_NLU_LOCAL_DATA/official/2026-11-30-official-1): greedy as
decode-v8a-ls.sh (decode.py --beam 1 --end-open --valid-rules 1, branch 3 by default) and the n-best as
decode-v8alsnb.sh (--beam 8 --nbest 8 --branch 4 --end-open --valid-rules 1). The moves become circuits on the JS side
(oracle2.mjs replay, as e1/write.mjs). The reader runs on the CPU only, one thread.

--fast 1 (default; 0: the old path): decode.py --fast, the same readings up to float rounding, several times faster
(e1/SPEED.md "Reading"). A reading that reaches a dead end ("no finished reading") is read again with --end-gather
(the answer then says greedy.endGather / nbestEndGather).
"""
import json, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '1')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'e1'))


def main():
    a = sys.argv[1:]
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    model, device, valid = opt('--model', None), opt('--device', 'cpu'), int(opt('--valid-rules', '1'))
    fast = opt('--fast', '1') != '0'          # decode.py --fast (e1/SPEED.md "Reading"): the same readings up to float rounding
    if device != 'cpu': raise SystemExit('brainvss worker: only the CPU is supported (device %r)' % device)
    from decode import Reader
    from context import set_valid
    t = time.time()
    R = Reader(model, 1, fast=fast)
    R.branch_atoms = False; R.relax_head = False; R.rekey_head = False; R.end_open = True     # decode.py --end-open
    # decode.py --branch-atoms (E7b; strategies/brainvss/e7b): close atoms, gathers and claims branch like keys; opt-in by
    # SOP_NLU_BRAINVSS_BRANCH_ATOMS=1 (docs/results/2026-12-06-noise-revisit), off by default
    if os.environ.get('SOP_NLU_BRAINVSS_BRANCH_ATOMS', '0') == '1': R.branch_atoms = True
    if valid: set_valid(valid)                                                             # decode.py --valid-rules
    if R.parity2: R.end_open = True
    # evaluation only (docs/results/2026-12-07-oracle-hints): SOP_NLU_BRAINVSS_CHANNELS=<jsonl of {words, channel}> replaces
    # the segmenter's word-role channel of a message whose words are those of a line, or a contiguous run of them (a part
    # of a long piece read in parts gets the rows of its words); every other message keeps the segmenter's channel
    gold = os.environ.get('SOP_NLU_BRAINVSS_CHANNELS')
    if gold:
        import numpy as np
        table = [json.loads(l) for l in open(gold) if l.strip()]
        log = os.environ.get('SOP_NLU_BRAINVSS_CHANNELS_LOG')     # one line per message: replaced or not, and its words
        def override(words):
            n = len(words); hit = None
            for r in table:
                W = r['words']
                for s in range(len(W) - n + 1):
                    if W[s:s + n] == words:
                        hit = np.zeros((n + 1, len(r['channel'][0])), np.float32); hit[:n] = np.asarray(r['channel'][s:s + n], np.float32)
                        break
                if hit is not None: break
            if log:
                with open(log, 'a') as f: f.write(json.dumps({'replaced': hit is not None, 'words': n, 'text': ' '.join(words)[:80]}) + '\n')
            return hit
        R.channel_override = override

    def read(words, gaps, post, beam, reuse=True):
        """R.read; a reading that reaches a dead end ('no finished reading': a wire left with two stars at a single-valued
        key after the last word, which the coordinations opened there did not gather) is read again with
        --end-gather (decode.py Reader.dup_gather), so every message that reads without it keeps its reading"""
        try: return R.read(words, gaps, post, beam, reuse=reuse), False
        except RuntimeError as e:
            if 'no finished reading' not in str(e): raise
        R.end_gather = True
        try: return R.read(words, gaps, post, beam, reuse=True), True
        finally: R.end_gather = False
    space = None; segmenters = {}

    def seg_of(d):
        """the syntacticSegmenter of folder d: when d is this model's folder and model.pt carries it as the word-role channel
        (segmenter "."), the reader's own copy (R.ctagger, the same checkpoint dict), so it is not loaded a second time"""
        import seg_scores
        if R.ctagger is not None and os.path.realpath(d) == os.path.realpath(model) and getattr(R.ctagger[0], 'heads', None):
            return R.ctagger
        return seg_scores.load(d)
    # --preload seg=DIR,stars: load what the first-reading selector needs at start, not at the first message
    for item in filter(None, opt('--preload', '').split(',')):
        if item == 'stars':
            from star_scores import Space
            space = Space()
        elif item.startswith('seg='):
            segmenters[item[4:]] = seg_of(item[4:])
    print(json.dumps({'ready': True, 'device': 'cpu', 'model': model, 'fast': fast, 'ms_load': round((time.time() - t) * 1000)}), flush=True)
    for line in sys.stdin:
        req = json.loads(line); out = {'id': req.get('id')}
        try:
            if 'seg' in req:
                import seg_scores
                d = req['segmenter']
                if d not in segmenters: segmenters[d] = seg_of(d)
                q = req['seg']
                h = seg_scores.heads_of(segmenters[d], [(q['words'], q['gaps'])])[0] if q['words'] else None
                out['segScores'] = seg_scores.scores_of(h, q['labels'])
                print(json.dumps(out), flush=True)
                continue
            if 'stars' in req:
                from star_scores import Space, star_scores
                if space is None:
                    space = Space()
                out['cosines'] = star_scores(req['stars'], space)
                print(json.dumps(out), flush=True)
                continue
            words, gaps, post = req['words'], req['gaps'], req.get('stations')
            if 'force' in req:
                t = time.time(); out['forced'] = []; first = True
                bl = getattr(R, 'branch_lim', 4.0); R.branch_lim = 1e9
                try:
                    for mv in req['force']:
                        lp = None
                        if mv:
                            R.oracle = mv; R.onorm = R.norm_moves(mv)
                            try:
                                fin, _ = read(words, gaps, post, int(req.get('beam', 8)), reuse=not first); first = False
                                ok = [F.logp for F in fin if R.norm_moves(F.moves) == R.onorm]
                                lp = round(max(ok), 3) if ok else None
                            except Exception:
                                lp = None
                            finally:
                                R.oracle = None; R.onorm = None
                        out['forced'].append(lp)
                finally:
                    R.branch_lim = bl
                out['ms_force'] = round((time.time() - t) * 1000, 1)
                print(json.dumps(out), flush=True)
                continue
            # the beam first, then greedy with the beam's cache (Reader.read reuse): greedy's contexts are all among the beam's
            # (docs/results/2026-12-06-speed); every request starts from the message's own tables and an empty cache
            fresh = not req.get('reuse')      # reuse: a second request on the message just read (index.mjs lazyBeam)
            beam = int(req.get('beam', 0))
            if beam > 1:
                t = time.time(); R.branch_lim = float(req.get('branch', 4.0)); nmax = int(req.get('nbest', 8))
                try:
                    seen, nb = set(), []
                    fin, again = read(words, gaps, post, beam, reuse=not fresh); fresh = False
                    if again: out['nbestEndGather'] = True
                    for F in fin:      # as decode.py main --nbest: distinct circuits, best first
                        sg = R.signature(F.S)
                        if sg in seen: continue
                        seen.add(sg); nb.append({'moves': F.moves, 'logp': round(F.logp, 3)})
                        if len(nb) >= nmax: break
                    out['nbest'] = nb
                except Exception as e:
                    out['nbest'] = None; out['nbestError'] = type(e).__name__ + ': ' + str(e)[:200]
                out['ms_beam'] = round((time.time() - t) * 1000, 1)
            if req.get('greedy', True):
                t = time.time(); R.branch_lim = float(req.get('greedyBranch', 3.0))
                try:
                    fin, again = read(words, gaps, post, 1, reuse=not fresh); H = fin[0]
                    out['greedy'] = {'moves': H.moves, 'logp': round(H.logp, 3)}
                    if again: out['greedy']['endGather'] = True
                except Exception as e:
                    out['greedy'] = {'error': type(e).__name__ + ': ' + str(e)[:200]}
                out['ms_greedy'] = round((time.time() - t) * 1000, 1)
            # the semantic-goal hints of the same segmenter pass (decode.py prepare; SOP_NLU_SEGMENTER_HINTS), per word
            if req.get('hints') and getattr(R, 'hints', None) is not None: out['hints'] = dict(R.hints, words=list(words))
        except Exception as e:
            out['error'] = type(e).__name__ + ': ' + str(e)[:200]
        print(json.dumps(out), flush=True)


if __name__ == '__main__':
    main()
