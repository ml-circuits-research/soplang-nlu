#!/usr/bin/env bash
# brainVSS E1L: one line per run decoded greedy on the dev split: grouping, exact, label coordinations found, and the
# class table's readouts (class B: a coordination inside a clause or relation; coordination words at the message level
# and inside a wire, read right with the skeleton right). CPU, one process.
#   strategies/brainvss/e1/rootcause/track.sh <tag (b1, b1eo)> <run> [run ...]
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../../tools/local-paths.sh"   # SOP_NLU_LOCAL_DATA, SOP_NLU_RUNS
cd /home/salboaie/work/sopworlds/soplang-nlu
O=$SOP_NLU_LOCAL_DATA/brainvss/rootcause/decode; PY=/home/salboaie/nlp-venv/bin/python; tag=$1; shift
for run in "$@"; do
  f=$O/$run-dev-$tag
  [ -f $f-measure.json ] || { echo "$run: no dev decode ($tag)"; continue; }
  [ -f $SOP_NLU_LOCAL_DATA/brainvss/rootcause/classes-dev-$run-$tag.json ] || CUDA_VISIBLE_DEVICES= $PY strategies/brainvss/e1/rootcause/classes.py $SOP_NLU_LOCAL_DATA/brainvss/e1/dev.jsonl $SOP_NLU_LOCAL_DATA/brainvss/rootcause/classes-dev-$run-$tag.json r=$f-decoded.jsonl > /dev/null
  $PY - "$f-measure.json" "$SOP_NLU_LOCAL_DATA/brainvss/rootcause/classes-dev-$run-$tag.json" "$run" <<'EOF'
import json, sys
m = json.load(open(sys.argv[1]))['all']; c = json.load(open(sys.argv[2]))['r']
g = c['grouping right by class of message']; k = c['coordination words reached with the skeleton right']
f = lambda d: '%d/%d' % (d['right'], d['n']) if d else '-'
print('%-12s grouping %.2f  exact %.2f  coord found %.1f | B %s | coord at message level %s | coord inside a wire %s' % (
    sys.argv[3], m['grouping exact %'], m['exact % (of decoded messages)'], m['label coordinations found exactly (conjuncts and holder) %'],
    f(g.get('B coordination inside a wire')), f(k.get('coordination opens at the message level')), f(k.get('coordination opens inside a clause or relation'))))
EOF
done
