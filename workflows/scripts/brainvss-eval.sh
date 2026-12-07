#!/usr/bin/env bash
# The CPU glue between the steps of workflows/evaluate-brainvss.md: one stage per call. It is
# $SOP_NLU_RUNS/2026-12-07-c24/evaluate-c24.sh cut at the points where that script called export-slim, hybrid-judge.sh,
# fit.py, fit-ens.py or read-full.mjs, which are now steps of their own (workflows/jobs/*.md). The run names are
# parameters, so the same stages evaluate c25 against c24.
#   bash workflows/scripts/brainvss-eval.sh STAGE TAG PREV RUN WORK TRAIN_TEXTS BASE_VERDICTS
#     STAGE          selector-pools | selector-features | chooser-pools | chooser-features | official-todo | score
#     TAG, PREV      the new and the earlier model tag (c24, c23)
#     RUN            the training run (v24-ka-c24); the slim model is $SOP_NLU_LOCAL_DATA/brainvss/model/RUN-slim
#     WORK           the evaluation folder ($SOP_NLU_RUNS/2026-12-07-c24)
#     TRAIN_TEXTS    the train texts of the run ($SOP_NLU_LOCAL_DATA/brainvss/e1/v24/train.texts.json): removed from the fitting texts
#     BASE_VERDICTS  the verdicts that scored the earlier model ($SOP_NLU_RUNS/2026-12-06-noise-revisit/scratch/verdicts-c23.jsonl)
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
STAGE=$1 TAG=$2 PREV=$3 RUN=$4 H=$5 TRAIN=$6 BASE=$7
N=/home/salboaie/work/sopworlds/soplang-nlu; cd "$N"
NR=$SOP_NLU_RUNS/2026-12-06-noise-revisit; R=$SOP_NLU_RUNS/2026-12-04-official-3; M=$SOP_NLU_LOCAL_DATA/brainvss/model
MD=$M/$RUN-slim; P=$SOP_NLU_LOCAL_DATA/segmenter-pretrain; RD=$SOP_NLU_RUNS/2026-12-06-reranker; ED=$SOP_NLU_RUNS/2026-12-06-ensemble-chooser
RS=run-scripts/2026-12-06-reranker; NS=run-scripts/2026-12-06-noise-revisit; ES=run-scripts/2026-12-06-ensemble-chooser   # their scripts, in git
L=$SOP_NLU_LOCAL_DATA/brainvss/reranker/$TAG; X=$SOP_NLU_LOCAL_DATA/brainvss/ensemble-$TAG; RV=$SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d22seg-e1
PY=$HOME/nlp-venv/bin/python
# Verdicts known before this evaluation: the earlier model's selector and chooser verdicts and the judged pairs of its evaluation.
KPREV="$SOP_NLU_LOCAL_DATA/brainvss/reranker/$PREV/seg-verdicts.jsonl $SOP_NLU_LOCAL_DATA/brainvss/ensemble-$PREV/seg-ens-verdicts.jsonl $(ls $NR/judge/*/verdicts.jsonl | tr "\n" " ")"
mkdir -p "$H/logs" "$H/scratch" "$H/judge" "$L/derived" "$X/logs"
export SOP_NLU_BRAINVSS_ENSEMBLE=0
unset SOP_NLU_LONG_CUTS SOP_NLU_BRAINVSS_BRANCH_ATOMS
log() { echo "$(date -Is) $*" | tee -a "$H/logs/evaluate-$TAG.log"; }

case "$STAGE" in
selector-pools)
  # Fitting texts (the run's train texts removed), decoded by the new model; the seg-dev pairs without a verdict -> $L/seg-todo.jsonl.
  node $RS/scope.mjs "$TRAIN" > $L/scope.json
  node -e "
const fs=require('fs'); const s=JSON.parse(fs.readFileSync('$L/scope.json')); const keep=new Set(s.keepDev)
const dev=fs.readFileSync('$SOP_NLU_LOCAL_DATA/brainvss/e1/v11/dev.inputs.jsonl','utf8').split('\n').filter(Boolean).map(JSON.parse).filter(r=>keep.has(r.id))
fs.writeFileSync('$L/dev.texts.jsonl', dev.map(r=>JSON.stringify({set:'dev',id:r.id,text:r.text,moves:r.moves})).join('\n')+'\n')
fs.writeFileSync('$L/seg.texts.jsonl', s.keepSegments.map(t=>JSON.stringify({set:'seg',text:t})).join('\n')+'\n')"
  for i in 0 1 2 3 4 5 6 7 8 9; do node $RS/decode.mjs $MD $L/dev.texts.jsonl $L/dev.$i.jsonl $i/10 > $L/dev.$i.log 2>&1 & done
  for i in 0 1 2 3; do node $RS/decode.mjs $MD $L/seg.texts.jsonl $L/seg.$i.jsonl $i/4 > $L/seg.$i.log 2>&1 & done
  wait; log "pools decoded"
  node $RS/seg-pairs.mjs $L/seg.[0-9].jsonl > $L/seg-pairs.jsonl
  for d in $RD/packets/seg-*; do node $RS/join-verdicts.mjs $L/seg-pairs.jsonl $d; done > $L/seg-earlier.jsonl
  node $NS/todo.mjs $L/seg-pairs.jsonl $L/seg $L/seg-earlier.jsonl $(cat $SOP_NLU_LOCAL_DATA/brainvss/ensemble-c22/known-verdicts.txt | tr ',' ' ') $SOP_NLU_LOCAL_DATA/brainvss/ensemble-c22/seg-ens-verdicts.jsonl $SOP_NLU_RUNS/2026-12-04-real-segments-dev/verdicts.jsonl $KPREV | tee -a "$H/logs/evaluate-$TAG.log"
  ;;
selector-features)
  # Known + newly judged verdicts; the fitting features scored by the segmenter out of fold.
  cat $L/seg-known.jsonl "$H/judge/seg-sel/verdicts.jsonl" > $L/seg-verdicts.jsonl
  cat $L/dev.[0-9].jsonl $L/seg.[0-9].jsonl | node $RS/features.mjs > $L/derived/fit.features.jsonl
  $PY $RS/segscore.py --f0 $P/p0 --f1 $P/p1 --oof < $L/derived/fit.features.jsonl > $L/derived/fit.scored.jsonl
  log "selector features scored"
  ;;
chooser-pools)
  # The pools augmented with rVSS readings; the ensemble pairs without a verdict -> $X/seg-todo.jsonl.
  cp $L/fit.json "$H/fit-selector-$TAG.json"
  cat $L/dev.[0-9].jsonl $L/seg.[0-9].jsonl > $X/fit.pools.jsonl
  for i in $(seq 0 9); do SOP_NLU_RVSS_MODEL=$RV SOP_NLU_RVSS_PYTHON=$PY CUDA_VISIBLE_DEVICES= node $ES/augment.mjs $MD $X/fit.pools.jsonl $X/fit.aug.$i.jsonl $i/10 > $X/logs/aug.$i.log 2>&1 & done
  wait; log "pools augmented with rVSS"
  cat $X/fit.aug.*.jsonl | node $ES/features-ens.mjs > $X/fit.features.jsonl
  $PY $RS/segscore.py --f0 $P/p0 --f1 $P/p1 --oof < $X/fit.features.jsonl > $X/fit.scored.jsonl
  K=$(cat $SOP_NLU_LOCAL_DATA/brainvss/ensemble-c22/known-verdicts.txt),$SOP_NLU_LOCAL_DATA/brainvss/ensemble-c22/seg-ens-verdicts.jsonl,$SOP_NLU_LOCAL_DATA/brainvss/reranker/$PREV/seg-verdicts.jsonl,$SOP_NLU_LOCAL_DATA/brainvss/ensemble-$PREV/seg-ens-verdicts.jsonl,$L/seg-verdicts.jsonl
  node $ES/seg-pairs.mjs $X/fit.features.jsonl $K all > $X/seg-pairs-all.jsonl
  node $NS/todo.mjs $X/seg-pairs-all.jsonl $X/seg $SOP_NLU_RUNS/2026-12-04-real-segments-dev/verdicts.jsonl $KPREV | tee -a "$H/logs/evaluate-$TAG.log"
  echo "$K" > $X/known-verdicts.txt
  ;;
chooser-features)
  cat $X/seg-known.jsonl "$H/judge/seg-ens/verdicts.jsonl" > $X/seg-ens-verdicts.jsonl
  echo "$(cat $X/known-verdicts.txt),$X/seg-ens-verdicts.jsonl" > $X/chooser-verdicts.txt
  log "chooser verdicts joined"
  ;;
official-todo)
  # The official v3 pairs of both new readers that no verdict covers -> $H/scratch/off-$TAG-todo.jsonl.
  node tests/benchmark/syntax/official/score-v3.mjs $R --readers brainvss-$TAG-cut,brainvss-$TAG-ens-paren-line --verdicts "$BASE" --pairs $H/scratch/pairs-$TAG.jsonl --out ../$(basename "$H")/scratch/before-$TAG > /dev/null
  node tests/benchmark/syntax/official/score-v3.mjs $R --readers brainvss-$TAG-cut,brainvss-$TAG-ens-paren-line --pairs $H/scratch/pairs-$TAG-old.jsonl --out ../$(basename "$H")/scratch/before-$TAG-old > /dev/null
  grep '"grade":null' $H/scratch/pairs-$TAG.jsonl > $H/scratch/pairs-$TAG-new.jsonl || true
  node -e "
const fs=require('fs'); const jl=f=>fs.readFileSync(f,'utf8').split('\n').filter(Boolean).map(JSON.parse)
const need=new Set(jl('$H/scratch/pairs-$TAG-new.jsonl').map(p=>p.text+'\0'+p.core))
fs.writeFileSync('$H/scratch/pairs-$TAG-new-old.jsonl', jl('$H/scratch/pairs-$TAG-old.jsonl').filter(p=>need.has(p.text+'\0'+p.core)).map(p=>JSON.stringify(p)).join('\n')+'\n')"
  node $NS/todo.mjs $H/scratch/pairs-$TAG-new-old.jsonl $H/scratch/off-$TAG $(ls $H/judge/*/verdicts.jsonl 2>/dev/null | tr "\n" " ") $KPREV | tee -a "$H/logs/evaluate-$TAG.log"
  ;;
score)
  cat "$BASE" $H/scratch/off-$TAG-known.jsonl $H/judge/off/verdicts.jsonl > $H/scratch/verdicts-$TAG.jsonl
  node tests/benchmark/syntax/official/score-v3.mjs $R --readers brainvss-$PREV-cut,brainvss-$TAG-cut,brainvss-$PREV-ens-paren-line,brainvss-$TAG-ens-paren-line,spacy-lab \
    --verdicts $H/scratch/verdicts-$TAG.jsonl --out ../$(basename "$H")/results-$TAG > $H/logs/score-$TAG.log 2>&1
  node $RS/compare.mjs $H/scratch/verdicts-$TAG.jsonl brainvss-$PREV-cut brainvss-$TAG-cut > $H/compare-$TAG-alone.txt 2>&1
  node $RS/compare.mjs $H/scratch/verdicts-$TAG.jsonl brainvss-$PREV-ens-paren-line brainvss-$TAG-ens-paren-line > $H/compare-$TAG-ens.txt 2>&1
  cp $MD/first-reading-ens.json $H/chooser-$TAG.json
  log SCORED; date -Is > $H/$TAG.done
  ;;
*) echo "unknown stage $STAGE" >&2; exit 2 ;;
esac
