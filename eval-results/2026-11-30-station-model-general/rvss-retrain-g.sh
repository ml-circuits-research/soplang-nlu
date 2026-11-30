#!/usr/bin/env bash
# rVSS retrained on the stations of the general station model (general-2026-11-30): the recipe, NOT run yet.
# Two chains, each into NEW model folders (suffix -g); nothing existing is overwritten.
#   A  the installed model a19b (.local-data/rvss/model/current -> vsa2k2hmm-a19b): d9f -> dag12 -> g15 -> a17 -> a19b
#   B  the held-out rVSS used for fair comparisons (.local-data/brainvss/b3/runs/heldout-e8): the a19b recipe on d19nf
#      (d19s without the fresh-f texts), 2 epochs from scratch then 6 epochs one at a time
# Usage (from soplang-nlu/):  eval-results/2026-11-30-station-model-general/rvss-retrain-g.sh A|B|both
# Every GPU job goes through tools/gpu-run.sh (one at a time); the CPU steps use at most 4 processes.
# Read the docs page docs/project/station-model.md, section "Retraining the readers", first.
set -euo pipefail
cd /home/salboaie/work/sopworlds/soplang-nlu
M=.local-data/rvss/model; B3=.local-data/brainvss/b3; PY=/home/salboaie/nlp-venv/bin/python
G=$M/stations.general.jsonl; GF=$M/stations-fresh-f.general.jsonl
# The prepared sets (.npz) hold no station posteriors: train.py reads them from --hmm when it loads the data, and
# decode.py / rollin.py from SOP_RVSS_STATIONS (one file; default the OLD stations.jsonl). So only the roll-in set,
# made by a model's own free running, must be made again; every other set is reused as it is.
export SOP_RVSS_STATIONS=$G
[ -s $G ] && [ -s $GF ] || { echo "missing $G or $GF (lib/stations.mjs --model general-2026-11-30)"; exit 1; }
T="strategies/rvss/model/train.py --k2 64 --hmm $G"
F="--lr 0.005 --lr-scalar 0.002"          # every fine-tuning stage

chainA() {
  # A0 (CPU, ~3 min): the two sets that were deleted on 2026-11-28 (d9f2: targets 9f76a39; d12: targets 195075d),
  # prepared again from the moves kept in at-9f76a39/ and at-195075d/. Today's export.mjs, prep.py and
  # lib/syntax.mjs wordsOf are used: compare the counts with the originals before training (prep-d9f2.log:
  # train 165,123 messages / 5,339,778 acts, dev-B 15,078 / 398,097; d12: rollin12.log and the dag12 log: train
  # 165,148 messages / 5,343,124 acts, dev-B 15,079 / 398,394).
  [ -s $M/d9f2.train.npz ] || { node strategies/rvss/model/export.mjs --in at-9f76a39 --name distill9f --no-labels
    $PY strategies/rvss/model/prep.py $M/distill9f.jsonl $M/d9f2 --workers 4 --view 2 > $M/prep-d9f2-g.log; }
  [ -s $M/d12.train.npz ] || { node strategies/rvss/model/export.mjs --in at-195075d --name distill12 --no-labels
    $PY strategies/rvss/model/prep.py $M/distill12.jsonl $M/d12 --workers 4 --view 2 > $M/prep-d12-g.log; }
  # A1 (GPU, ~22 min): d9f from scratch, 3 epochs, lr 0.02 / 0.005 (train.py defaults), seed 1
  tools/gpu-run.sh $PY $T --model vsa --data d9f2 --dev d9f2 --epochs 3 --out $M/vsa2k2hmm-d9f-g > $M/vsa2k2hmm-d9f-g.log 2>&1
  # A2 (GPU, ~8 min): ft12, only to make the roll-in set
  tools/gpu-run.sh $PY $T --data d12 --init $M/vsa2k2hmm-d9f-g --epochs 1 $F --out $M/vsa2k2hmm-ft12-g > $M/vsa2k2hmm-ft12-g.log 2>&1
  # A3 (CPU, ~5 min): roll-in on ft12-g's own moves (stride 4, follow 1.0), with the general stations
  CUDA_VISIBLE_DEVICES= $PY strategies/rvss/model/rollin.py $M/vsa2k2hmm-ft12-g $M/distill12.jsonl $M/rollin12g \
    --workers 4 --follow 1.0 --stride 4 > $M/rollin12g.log 2>&1
  # A4 (GPU, ~8 min): dag12 from d9f, d12 + roll-in drawn 1:4
  tools/gpu-run.sh $PY $T --data d12,rollin12g --data-weight 1,4 --init $M/vsa2k2hmm-d9f-g --epochs 1 $F \
    --out $M/vsa2k2hmm-dag12-g > $M/vsa2k2hmm-dag12-g.log 2>&1
  # A5 (GPU, ~9 min): g15, webmeet + general corpora
  tools/gpu-run.sh $PY $T --data d15g --dev d15g --init $M/vsa2k2hmm-dag12-g --epochs 1 $F --out $M/vsa2k2hmm-g15-g > $M/vsa2k2hmm-g15-g.log 2>&1
  # A6 (GPU, ~19 min): a17, all data spaCy first, 2 epochs (no --focus: the a17 kept was trained without it)
  tools/gpu-run.sh $PY $T --data d17s --dev d16l --init $M/vsa2k2hmm-g15-g --epochs 2 $F --out $M/vsa2k2hmm-a17-g > $M/vsa2k2hmm-a17-g.log 2>&1
  # A7 (GPU, ~20 min): a19b, the level-4 labels, 2 epochs
  tools/gpu-run.sh $PY $T --data d19s --dev d16l --init $M/vsa2k2hmm-a17-g --epochs 2 $F --out $M/vsa2k2hmm-a19b-g > $M/vsa2k2hmm-a19b-g.log 2>&1
  cp $M/vsa2k2hmm-a19b/reading.json $M/vsa2k2hmm-a19b-g/          # beam 4, as a19b reads
}

chainB() {
  # B uses brainVSS B3's copy of the rVSS trainer (strategies/brainvss/b3/train.py, without --vote = the rVSS pilot
  # alone); its --hmm takes a comma list. The set d19nf is in .local-data/brainvss/b3/ already (no stations inside).
  TB="strategies/brainvss/b3/train.py --data d19nf --dev-split fresh-f --k2 64 --hmm $G,$GF"
  mkdir -p $B3/runs
  # B1 (GPU, ~19 min): epoch 2 = control-s1: 2 epochs from scratch, lr 0.02 / 0.005, seed 1
  tools/gpu-run.sh $PY $TB --epochs 2 --seed 1 --out $B3/runs/control-s1-g > $B3/runs/control-s1-g.log 2>&1
  # B2 (GPU, 6 x ~10 min): epochs 3..8, each one epoch from the previous at lr 0.005 / 0.002
  prev=$B3/runs/control-s1-g
  for k in 3 4 5 6 7 8; do
    tools/gpu-run.sh $PY $TB --init $prev --epochs 1 $F --out $B3/runs/heldout-e$k-g > $B3/runs/heldout-e$k-g.log 2>&1
    prev=$B3/runs/heldout-e$k-g
  done
  # the held-out rVSS-g is heldout-e8-g (the recipe's end, fixed in advance). Decoding it on fresh f (CPU, as
  # strategies/brainvss/b3/heldout.sh does) needs SOP_RVSS_STATIONS=$G (exported above).
}

case "${1:-}" in
  A) chainA ;;
  B) chainB ;;
  both) chainA; chainB ;;
  *) echo "usage: $0 A|B|both"; exit 2 ;;
esac
# Reading with a -g model: decode.py and rollin.py look the posteriors up in SOP_RVSS_STATIONS (export it as above);
# the strategy module (strategies/rvss/index.mjs) computes them live through lib/stations.mjs, so run it with
# SOP_STATIONS=general-2026-11-30 and SOP_NLU_RVSS_MODEL=<the -g model folder>. A -g model given the old stations
# (or an old model given the new ones) reads with inputs it was not trained on, and no error says so.
