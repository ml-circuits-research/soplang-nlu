"""Scores circuits with the verifier: P(the circuit is acceptable) for every line {text, sop, ...} of a jsonl.

  /home/salboaie/nlp-venv/bin/python tests/benchmark/syntax/verifier/score.py --in circuits.jsonl --out scored.jsonl
  (CPU by default; on the GPU only through tools/gpu-run.sh with --device cuda)

Every input line is written back with `score` (0..1, higher = more likely acceptable) and `valid`. A circuit that is
not valid for its message (validateSyntax) gets score 0 without being read by the model. Lines that send a circuit
to a judge: score below --threshold (default from the model's threshold.json, when present), printed as a count.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse
import json
import os
import subprocess
import sys
import time

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from model import predict, read_jsonl, write_jsonl  # noqa: E402

DEFAULT_MODEL = os.path.join(LOCAL_DATA, 'verifier/models/final')

parser = argparse.ArgumentParser()
parser.add_argument('--in', dest='source', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--model', default=DEFAULT_MODEL)
parser.add_argument('--device', default='cpu', help='cpu or cuda (cuda only through tools/gpu-run.sh)')
parser.add_argument('--threads', type=int, default=4, help='CPU threads (at most 4 on the shared machine)')
parser.add_argument('--token-budget', type=int, default=None, help='padded tokens per batch')
parser.add_argument('--threshold', type=float, default=None)
args = parser.parse_args()

torch.set_num_threads(args.threads)
device = torch.device(args.device)
with open(args.source) as handle:
    prepared = subprocess.run(['node', os.path.join(here, 'prepare.mjs')], stdin=handle, capture_output=True, text=True, check=True).stdout
rows = [json.loads(line) for line in prepared.splitlines() if line.strip()]

tokenizer = AutoTokenizer.from_pretrained(args.model)
# bf16 on the GPU; float32 on the CPU, where bf16 matrix products are slow on many processors
dtype = torch.bfloat16 if device.type == 'cuda' else torch.float32
model = AutoModelForSequenceClassification.from_pretrained(args.model, dtype=dtype, attn_implementation='sdpa', reference_compile=False).to(device)
valid = [row for row in rows if row['valid']]
started = time.time()
budget = args.token_budget or (32768 if device.type == 'cuda' else 4096)
scores = predict(model, tokenizer, valid, device, token_budget=budget, dtype=dtype) if valid else []
seconds = time.time() - started
for row, score in zip(valid, scores):
    row['score'] = score
for row in rows:
    row.setdefault('score', 0.0)
    del row['input']
write_jsonl(args.out, rows)

threshold = args.threshold
threshold_file = os.path.join(args.model, 'threshold.json')
if threshold is None and os.path.exists(threshold_file):
    with open(threshold_file) as handle:
        threshold = json.load(handle)['threshold']
summary = {'rows': len(rows), 'valid': len(valid), 'seconds': round(seconds, 2),
           'circuits_per_second': round(len(valid) / seconds, 1) if seconds else None, 'device': args.device}
if threshold is not None:
    summary.update(threshold=threshold, doubtful=sum(1 for row in rows if row['score'] < threshold))
print(json.dumps(summary))
