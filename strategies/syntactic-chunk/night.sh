#!/bin/bash
# night.sh LANES [FOLDER]: when spaCy and rVSS have read all the messages, brainVSS reads the wordings on which they differ,
# those that stand for most rows first; what language models were asked about comes before all else (asked.json).
cd "$(dirname "$0")/../.."; L=$1; F=$(realpath ${2:-../local-data/soplang-nlu/syntactic-chunk}); D=strategies/syntactic-chunk; say(){ echo "$(date +%H:%M:%S) $*"; }
upto(){ local n=0; until eval "$1"; do sleep 10; n=$((n+10)); [ $n -lt $2 ] || { say "waited too long for: $1"; exit 1; }; done; }
upto "[ -e $F/read/spacy.done ] && [ -e $F/read/rvss.done ] && [ -e $F/plain/brainvss.done ]" 25000
say "$(cat $F/read/spacy.done) | $(cat $F/read/rvss.done) | $(cat $F/plain/brainvss.done)"
NEAR=1 node $D/differ.mjs $F/plain/messages.jsonl $F/plain/spacy $F/plain/rvss $F/plain/differ.json
python3 - $F/plain "$(dirname $F/plain)/rounds" <<'P'
import glob,json,sys
f,r=sys.argv[1:];M=[json.loads(l) for l in open(f+'/messages.jsonl')];at={m['text']:i for i,m in enumerate(M)}
asked={at[x['text']] for p in glob.glob(r+'/*/packets-225.jsonl') for l in open(p) for x in json.loads(l)['items']}
rest=[i for i in json.load(open(f+'/differ.json')) if i not in asked and not M[i]['held']]
json.dump(sorted(asked)+sorted(rest,key=lambda i:-M[i]['copies']),open(f+'/third.json','w'));print(len(asked),'asked,',len(rest),'more')
P
bash $D/read.sh brainvss $F/plain/messages.jsonl $F/plain/brainvss $L $F/plain/third.json; say "THE THIRD READER IS DONE"
