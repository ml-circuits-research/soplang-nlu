#!/bin/bash
# Bulk labelling: carries the Codex pass and the auto-labels through to the end, every 5 minutes.
#   tests/benchmark/syntax/bulk/supervise.sh
# Two lanes of Codex processes (10 in all): lane A (6) runs judge steps; lane B (4) runs write steps while messages the
# readers have not reached remain, then judge steps. When a lane's step ends, the step is published (judge:
# publish-opus.mjs --keep-judged, write: publish-written.mjs), committed in webmeet-dataset, recorded in
# .local-data/bulk-general/codex/steps.log, and the lane starts the next step of at most 50,000 rows. Every hour the
# auto-labels of newly routed chunks are written (route.mjs apply) and committed. One label tool runs at a time.
# When a step folder has STOP (Codex usage limit), the step is published and committed, no step starts any more and
# the supervisor ends once both lanes are idle. It also ends when there is nothing left to give Codex.
# Never push (the coordinator pushes).
R=/home/salboaie/work/sopworlds/soplang-nlu; W=$R/../webmeet-dataset; D=$R/.local-data/bulk-general; C=$D/codex; B=$R/tests/benchmark/syntax/bulk
LOG=$C/supervise.log; NODE="node --max-old-space-size=24000"
TRAILER=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01VCvMG5zonkWHcttafDP2X7'
cd $R
say() { echo "$(date +%FT%T) $*" >> $LOG; }
alive() { [ -s "$1/pid" ] && kill -0 $(cat "$1/pid") 2>/dev/null; }
commit() { # message, paths...
  local msg="$1"; shift
  (cd $W && { [ $# = 0 ] || git add "$@"; } && git add -u syntactic/general && git commit -q -m "$msg$TRAILER" && say "commit $(git log --oneline -1 | cut -c1-12)") || say "commit failed: $msg"
}
publish() { # step folder
  local F=$1 name=$(basename $1) stat
  [ -e $F/published ] && return
  if [[ $name == write-* ]]; then
    stat=$($NODE $B/publish-written.mjs $F 2>&1 | tr '\n' ' ')
    say "published $name: $stat"
    commit "syntactic/general: Codex bulk $name, circuits written by Codex for messages the readers had not reached (only valid ones; source and accepted_by codex): $(echo "$stat" | grep -o '"labelled":[0-9]*' | cut -d: -f2) labels"
  else
    local tag=2026-11-29-bulk-general-codex-${name#step-}
    stat=$($NODE tests/benchmark/syntax/vibe/publish-opus.mjs $F --tag $tag --judge gpt-6.2-sol --keep-judged 2>&1 | tr '\n' ' ')
    say "published $name: $stat"
    if ls $F/rvss/packet-*.verdicts.jsonl >/dev/null 2>&1; then
      say "published $name/rvss: $($NODE tests/benchmark/syntax/vibe/publish-opus.mjs $F/rvss --tag $tag-rvss --judge gpt-6.2-sol --keep-judged --source rvss 2>&1 | tail -1)"
    fi
    commit "syntactic/general: Codex bulk $name (judge-batch --mode full, lowest verifier score first): $(echo "$stat" | grep -o 'accepted: [0-9]*') , $(echo "$stat" | grep -o 'corrected: [0-9]*')" $(cd $W && ls annotations/syntax/v1/judged/$tag*.jsonl)
  fi
  touch $F/published
  say "STEP-DONE $name $(cat $F/run.log | tr '\n' ' ')"
}
next() { ls -d $C/$1-* 2>/dev/null | sed "s/.*$1-//" | sort -n | tail -1 | awk '{printf "%02d", $1 + 1}'; }
start() { # kind (step|write), parallel
  local kind=$1 j=$2 n out F rows
  [ -n "$(ls $C/*/STOP 2>/dev/null)" ] && return 1
  n=$(next $kind); [ -z "$n" ] && n=01
  # a small step only once every chunk is read (otherwise wait for the readers)
  local min=5000; [ $(ls $D/routed/codex-*.jsonl 2>/dev/null | wc -l) -ge $(ls $D/rvss/inputs-*.jsonl | wc -l) ] && min=1
  if [ $kind = write ]; then out=$($NODE $B/write-step.mjs $n --size 50000 --packet 200 --min $min 2>&1); else out=$($NODE $B/codex-step.mjs $n --size 50000 --packet 200 --min $min 2>&1); fi
  F=$C/$kind-$n; rows=$(echo "$out" | grep -o '"rows":[0-9]*' | cut -d: -f2)
  say "built $kind-$n: $out"
  if [ -z "$rows" ] || [ "$rows" = 0 ]; then return 1; fi
  setsid $B/codex-run.sh $F $j $([ $kind = write ] && echo write || echo judge) 200 > $F/nohup.log 2>&1 < /dev/null &
  echo $! > $F/pid
  echo $F
}
lastApply=0
say "supervisor started (pid $$)"
while true; do
  for F in $(ls -d $C/step-* $C/write-* 2>/dev/null); do
    [ -e $F/published ] || alive $F || { [ -s $F/rows.jsonl ] && publish $F; }
  done
  stop=$(cat $C/*/STOP 2>/dev/null | head -1)
  laneA=$(cat $C/laneA 2>/dev/null); laneB=$(cat $C/laneB 2>/dev/null)
  if [ -z "$stop" ]; then
    if [ -z "$laneA" ] || ! alive $laneA; then laneA=$(start step 6) || laneA=; echo "$laneA" > $C/laneA; fi
    if [ -z "$laneB" ] || ! alive $laneB; then laneB=$(start write 4) || laneB=$(start step 4) || laneB=; echo "$laneB" > $C/laneB; fi
  fi
  if [ $(( $(date +%s) - lastApply )) -ge 3600 ]; then
    a=$($NODE $B/route.mjs apply 2>&1 | tr '\n' ' '); say "apply: $a"
    echo "$a" | grep -q '"labelled":0' || commit "syntactic/general: more labels by rule b of the bulk calibration (newly routed chunks): $(echo "$a" | grep -o '"labelled":[0-9]*' | cut -d: -f2)" $(cd $W && ls annotations/syntax/v1/verified/2026-11-29-bulk-general-*.jsonl)
    lastApply=$(date +%s)
  fi
  busy=0; { [ -n "$laneA" ] && alive $laneA; } && busy=1; { [ -n "$laneB" ] && alive $laneB; } && busy=1
  if [ $busy = 0 ]; then
    if [ -n "$stop" ]; then say "USAGE-LIMIT stop: $stop"; break; fi
    if [ $(ls $D/routed/codex-*.jsonl 2>/dev/null | wc -l) -ge $(ls $D/rvss/inputs-*.jsonl | wc -l) ]; then say "ALL-DONE nothing left for Codex"; break; fi
  fi
  sleep 300
done
