#!/usr/bin/env bash
# rVSS on d20: the held-out recipe (the one behind .local-data/brainvss/b3/runs/heldout-e8, used for fair comparisons)
# with d20 in place of d19nf. NOT run yet: the coordinator starts it when the GPU is free.
#   eval-results/2026-11-30-rvss-d20/train-d20.sh a|b|both
#   a  the recipe as it was: 2 epochs from scratch (lr 0.02 / 0.005, seed 1), then 6 stages of 1 epoch each from the
#      previous (lr 0.005 / 0.002); the model of record is the last one (-e8)
#   b  the same with the provisional pick labels at half weight (--origin-weight pick=0.5; judge and written keep
#      weight 3, agreement / codex / plausible 1, as train.py's WEIGHT)
# Every GPU job goes through tools/gpu-run.sh (one at a time), into NEW folders; `current` and every existing model
# folder are left alone. The recipe used brainVSS B3's copy of the trainer (strategies/brainvss/b3/train.py, without
# --vote); that copy reads only .local-data/brainvss/b3/. rVSS's own train.py is the same code without the vote (the
# differences: B3 sorts the indices inside a batch and writes by-decision.json at the end), and since 2026-11-30 it
# also takes a comma list for --hmm, so it is used here on the sets in .local-data/rvss/model/.
# Time (from the logs: a19b 9.7 min, heldout-e3 9.5 min per epoch for ~2.95 M words): d20's training parts hold
# ~8.9 M words, so ~29 min per epoch: a ~4 h 10 min (8 epochs + loading), b the same; both ~8.5 h.
# Memory: about 3x the d19s run (~680 M view terms; ~18 GB of tensors on the device plus ~30 GB of host memory while
# loading, shared memory on this machine): run nothing else large beside it.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
M=.local-data/rvss/model; PY=/home/salboaie/nlp-venv/bin/python
H=$M/stations.jsonl,$M/stations-fresh-f.jsonl,$M/stations-d20.jsonl     # default station model webmeet-2026-11-27
for f in $M/stations.jsonl $M/stations-fresh-f.jsonl $M/stations-d20.jsonl $M/d20a.train.npz $M/d20b.train.npz \
         $M/d20c.train.npz $M/d20p.train.npz $M/d20f.fresh-f.npz; do [ -s $f ] || { echo "missing $f"; exit 1; }; done
T="strategies/rvss/model/train.py --data d20a,d20b,d20c,d20p --dev d20f --dev-split fresh-f --k2 64 --hmm $H"
F="--lr 0.005 --lr-scalar 0.002"

chain() {   # $1 = folder name stem, $2 = extra flags
  local s=$1 x=$2 prev out
  out=$M/$s-e2
  [ -s $out/log.json ] || tools/gpu-run.sh $PY $T $x --epochs 2 --seed 1 --out $out > $out.log 2>&1
  prev=$out
  for k in 3 4 5 6 7 8; do
    out=$M/$s-e$k
    [ -s $out/log.json ] || tools/gpu-run.sh $PY $T $x --init $prev --epochs 1 $F --out $out > $out.log 2>&1
    prev=$out
  done
  cp $M/vsa2k2hmm-a19b/reading.json $prev/      # beam 4, as a19b and the held-out rVSS read
  # decisions by kind and distance on fresh f (as B3 wrote by-decision.json), ~5 min mostly loading:
  tools/gpu-run.sh $PY $T $x --eval-only --by-decision --out $prev > $prev-bydec.log 2>&1
}

case "${1:-}" in
  a) chain vsa2k2hmm-d20 "" ;;
  b) chain vsa2k2hmm-d20pw "--origin-weight pick=0.5" ;;
  both) chain vsa2k2hmm-d20 ""; chain vsa2k2hmm-d20pw "--origin-weight pick=0.5" ;;
  *) echo "usage: $0 a|b|both"; exit 2 ;;
esac
# Reading a d20 model on the official benchmark: decode.py takes the posteriors from SOP_RVSS_STATIONS (one file;
# default stations.jsonl), so for texts outside it compute them first (node lib/stations.mjs <out> <inputs.jsonl>)
# and point SOP_RVSS_STATIONS there; the strategy module computes them live (default model, no setting needed).
