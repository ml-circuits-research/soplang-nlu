#!/bin/bash
# send.sh ROUND [SOURCE.jsonl MESSAGES]: the messages of a round go to Codex (225 a request) or to agy (150 a request, more it
# does not finish), through pworker. A new round takes the first MESSAGES of SOURCE, packets written by
# settle.mjs ask, that no earlier round holds. Answers in ROUND/, taken as wires in ROUND/settled-*.jsonl; run again, only what
# has no answer is asked. A request costs a part of a five-hour window, so requests are few and long.
# ENGINE=agy or codex, one for a round: a second model on the same messages makes a label 3 points surer (vote.mjs) and costs as
# much as as many new messages. AGY=model of agy; what another model of agy has answered in this round is not asked again.
cd "$(dirname "$0")/../.."; O=$(realpath -m "$1"); W=$PWD/../external/Ploinky-Worker/bin/pworker.mjs; mkdir -p "$O"
E=$(ls "$(dirname "$O")"/*/packets-225.jsonl 2>/dev/null | grep -v "^$O/" | paste -sd,)
[ -s "$O/packets-225.jsonl" ] || node --max-old-space-size=6000 strategies/syntactic-chunk/settle.mjs repack "$2" "$O/packets-225.jsonl" 225 $3 $E || exit 1
[ -s "$O/packets-150.jsonl" ] || node strategies/syntactic-chunk/settle.mjs repack "$O/packets-225.jsonl" "$O/packets-150.jsonl" 150 || exit 1
ids=(); chosen=()
for x in "codex-terra 225 3" "${AGY:-agy-file-hydrogen} 150 8"; do set -- $x; [[ $1 == ${ENGINE:?agy or codex}* ]] || continue; chosen+=("$1 $2")
  node -e 'const f=require("fs"),[o,m,n]=process.argv.slice(1),L=p=>f.readFileSync(p,"utf8").split("\n").filter(Boolean),done=new Set(m.startsWith("agy")?f.readdirSync(o).filter(x=>/^answers-agy-.*jsonl$/.test(x)&&x!=="answers-"+m+".jsonl").flatMap(x=>L(o+"/"+x)).map(JSON.parse).filter(a=>a.ok).map(a=>a.id):[]);f.writeFileSync(o+"/asked-"+m+".jsonl",L(o+"/packets-"+n+".jsonl").filter(l=>!done.has(JSON.parse(l).id)).join("\n")+"\n")' "$O" $1 $2 || exit 1
  id=$(node $W job batch --model $1 --in "$O/asked-$1.jsonl" --out "$O/answers-$1.jsonl" --purpose syntactic-chunk:settle --name "chunk-$(basename "$O")-$1" --parallel $3 < /dev/null | grep -o '"id": "[^"]*"' | head -1 | cut -d'"' -f4); ids+=($id); echo "$1 $id"; done
node $W job wait "${ids[@]}" --timeout 14000 < /dev/null | cut -c1-240
for x in "${chosen[@]}"; do set -- $x; node strategies/syntactic-chunk/settle.mjs take "$O/packets-$2.jsonl" "$O/answers-$1.jsonl" "$O/settled-$1.jsonl" $1; done
