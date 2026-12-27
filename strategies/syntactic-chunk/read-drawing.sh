#!/bin/bash
# read-drawing.sh READER LANES FOLDER [WAIT-FOR-FILE-GLOB]: one reader reads the drawing requests: first those with plain names
# (FOLDER/plain/messages.jsonl), then the ones that have no names of ours (FOLDER/messages.jsonl, the numbers of not-named.json).
# Goes on where it stopped. With a glob it waits, two hours at most, until such a file exists.
R=$1; L=$2; F=$3; n=0; cd "$(dirname "$0")"
if [ -n "$4" ]; then until compgen -G "$4" > /dev/null; do sleep 5; n=$((n+5)); [ $n -lt 7200 ] || exit 1; done; fi
bash read.sh $R $F/plain/messages.jsonl $F/plain/$R $L && bash read.sh $R $F/messages.jsonl $F/read/$R $L $F/not-named.json
