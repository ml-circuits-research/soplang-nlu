#!/bin/bash
# send.sh ROUND MESSAGES [LIST-FOLDER]: MESSAGES messages on which the readers differ go to Codex (225 a request) and to agy
# (150 a request, more it does not finish), the same ones to both, through pworker. Answers in ROUND/, taken as wires in
# ROUND/settled-*.jsonl; run again, only what has no answer is asked. A request of either costs a good part of its five-hour
# window, so requests are few and long. ENGINES=agy or ENGINES=codex: only that one now, the other when its window opens.
cd "$(dirname "$0")/../.."; O=$(realpath -m "$1"); N=$2; F=${3:-../local-data/soplang-nlu/syntactic-chunk/plain}; W=$PWD/../external/Ploinky-Worker/bin/pworker.mjs; mkdir -p "$O"
E=$(ls "$(dirname "$O")"/*/packets-225.jsonl 2>/dev/null | grep -v "^$O/")
[ -s "$O/packets-225.jsonl" ] || node strategies/syntactic-chunk/settle.mjs ask $F/messages.jsonl $F "$O/packets-225.jsonl" 225 $N $E || exit 1
[ -s "$O/packets-150.jsonl" ] || node strategies/syntactic-chunk/settle.mjs repack "$O/packets-225.jsonl" "$O/packets-150.jsonl" 150 || exit 1
ids=(); chosen=()
for x in "codex-terra 225 2" "agy-file-hydrogen 150 3"; do set -- $x; [[ $1 == ${ENGINES:-}* ]] || continue; chosen+=("$1 $2")
  id=$(node $W job batch --model $1 --in "$O/packets-$2.jsonl" --out "$O/answers-$1.jsonl" --purpose syntactic-chunk:settle --name "chunk-$(basename "$O")-$1" --parallel $3 < /dev/null | grep -o '"id": "[^"]*"' | head -1 | cut -d'"' -f4); ids+=($id); echo "$1 $id"; done
node $W job wait "${ids[@]}" --timeout 14000 < /dev/null | cut -c1-240
for x in "${chosen[@]}"; do set -- $x; node strategies/syntactic-chunk/settle.mjs take "$O/packets-$2.jsonl" "$O/answers-$1.jsonl" "$O/settled-$1.jsonl" $1; done
