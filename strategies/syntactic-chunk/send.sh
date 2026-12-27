#!/bin/bash
# send.sh ROUND [SOURCE.jsonl MESSAGES]: the messages of a round go to Codex (225 a request) and to agy (150 a request, more it
# does not finish), the same ones to both, through pworker. A new round takes the first MESSAGES of SOURCE, packets written by
# settle.mjs ask, that no earlier round holds. Answers in ROUND/, taken as wires in ROUND/settled-*.jsonl; run again, only what
# has no answer is asked. A request costs a part of a five-hour window, so requests are few and long.
# ENGINES=agy or ENGINES=codex: only that one now, the other when its window opens. AGY=model of agy (Helium: 27 December 2026,
# with Codex 80.1% of the open keys that both say alike are right, with Hydrogen 81.6%).
cd "$(dirname "$0")/../.."; O=$(realpath -m "$1"); W=$PWD/../external/Ploinky-Worker/bin/pworker.mjs; mkdir -p "$O"
E=$(ls "$(dirname "$O")"/*/packets-225.jsonl 2>/dev/null | grep -v "^$O/" | paste -sd,)
[ -s "$O/packets-225.jsonl" ] || node --max-old-space-size=6000 strategies/syntactic-chunk/settle.mjs repack "$2" "$O/packets-225.jsonl" 225 $3 $E || exit 1
[ -s "$O/packets-150.jsonl" ] || node strategies/syntactic-chunk/settle.mjs repack "$O/packets-225.jsonl" "$O/packets-150.jsonl" 150 || exit 1
ids=(); chosen=()
for x in "codex-terra 225 3" "${AGY:-agy-file-helium} 150 4"; do set -- $x; [[ $1 == ${ENGINES:-}* ]] || continue; chosen+=("$1 $2")
  id=$(node $W job batch --model $1 --in "$O/packets-$2.jsonl" --out "$O/answers-$1.jsonl" --purpose syntactic-chunk:settle --name "chunk-$(basename "$O")-$1" --parallel $3 < /dev/null | grep -o '"id": "[^"]*"' | head -1 | cut -d'"' -f4); ids+=($id); echo "$1 $id"; done
node $W job wait "${ids[@]}" --timeout 14000 < /dev/null | cut -c1-240
for x in "${chosen[@]}"; do set -- $x; node strategies/syntactic-chunk/settle.mjs take "$O/packets-$2.jsonl" "$O/answers-$1.jsonl" "$O/settled-$1.jsonl" $1; done
