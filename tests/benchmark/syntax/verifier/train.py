"""Trains the verifier: ModernBERT-base with one output, P(the circuit is acceptable), on (message, circuit) pairs.

Run on the GPU only through tools/gpu-run.sh (one GPU job at a time, memory capped):
  tools/gpu-run.sh /home/salboaie/nlp-venv/bin/python tests/benchmark/syntax/verifier/train.py \
      --data $SOP_NLU_LOCAL_DATA/verifier/holdout --out $SOP_NLU_LOCAL_DATA/verifier/models/holdout
Writes the model (bf16) and tokenizer to --out, the training log to --out/train-log.jsonl, and, for every
eval-*.jsonl of --data, the scores to --out/scores-<name>.jsonl.
"""
import argparse
import hashlib
import json
import math
import os
import time

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

from model import BASE, batches, collate, encode, predict, read_jsonl, write_jsonl

parser = argparse.ArgumentParser()
parser.add_argument('--data', required=True)
parser.add_argument('--out', required=True)
parser.add_argument('--epochs', type=float, default=3)
parser.add_argument('--lr', type=float, default=3e-5)
parser.add_argument('--token-budget', type=int, default=16384, help='padded tokens per batch')
parser.add_argument('--dev-share', type=float, default=0.0, help='share of messages kept apart to watch the training')
parser.add_argument('--seed', type=int, default=7)
args = parser.parse_args()

torch.manual_seed(args.seed)
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
os.makedirs(args.out, exist_ok=True)
log_file = open(os.path.join(args.out, 'train-log.jsonl'), 'a')


def log(**entry):
    entry['time'] = time.strftime('%H:%M:%S')
    print(json.dumps(entry), flush=True)
    log_file.write(json.dumps(entry) + '\n')
    log_file.flush()


rows = read_jsonl(os.path.join(args.data, 'train.jsonl'))
in_dev = lambda text: int(hashlib.sha1(text.encode()).hexdigest()[:8], 16) / 2 ** 32 < args.dev_share
train_rows = [row for row in rows if not in_dev(row['text'])]
dev_rows = [row for row in rows if in_dev(row['text'])]
log(event='data', train=len(train_rows), dev=len(dev_rows), positives=sum(row['label'] for row in train_rows))

tokenizer = AutoTokenizer.from_pretrained(BASE)
model = AutoModelForSequenceClassification.from_pretrained(BASE, num_labels=1, attn_implementation='sdpa', reference_compile=False).to(device)
ids = encode(tokenizer, train_rows)
labels = torch.tensor([float(row['label']) for row in train_rows])
log(event='tokens', mean=sum(map(len, ids)) / len(ids), max=max(map(len, ids)),
    cut=sum(1 for one in ids if len(one) >= 1024))

generator = torch.Generator().manual_seed(args.seed)
steps_per_epoch = len(batches(ids, args.token_budget))
total_steps = math.ceil(steps_per_epoch * args.epochs)
optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=0.01)
schedule = get_linear_schedule_with_warmup(optimizer, int(0.06 * total_steps), total_steps)
loss_fn = torch.nn.BCEWithLogitsLoss()


def auc(scores, truth):
    pairs = sorted(zip(scores, truth))
    positives = sum(truth)
    negatives = len(truth) - positives
    rank_sum, index = 0.0, 0
    while index < len(pairs):
        end = index
        while end < len(pairs) and pairs[end][0] == pairs[index][0]:
            end += 1
        rank_sum += sum(1 for k in range(index, end) if pairs[k][1]) * (index + end + 1) / 2
        index = end
    return (rank_sum - positives * (positives + 1) / 2) / (positives * negatives) if positives and negatives else None


step, epoch, started, running = 0, 0, time.time(), 0.0
while step < total_steps:
    model.train()
    for group in batches(ids, args.token_budget, shuffle=True, generator=generator):
        if step >= total_steps:
            break
        input_ids, mask = collate(ids, group, tokenizer.pad_token_id, device)
        with torch.autocast(device_type=device.type, dtype=torch.bfloat16):
            logits = model(input_ids=input_ids, attention_mask=mask).logits[:, 0]
        loss = loss_fn(logits.float(), labels[group].to(device))
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        schedule.step()
        optimizer.zero_grad(set_to_none=True)
        running += loss.item()
        step += 1
        if step % 100 == 0:
            log(event='step', step=step, of=total_steps, loss=running / 100, seconds=round(time.time() - started))
            running = 0.0
    epoch += 1
    if dev_rows:
        scores = predict(model, tokenizer, dev_rows, device)
        log(event='dev', epoch=epoch, auc=auc(scores, [row['label'] for row in dev_rows]),
            auc_real=auc([s for s, r in zip(scores, dev_rows) if r['kind'] != 'synthetic'],
                         [r['label'] for r in dev_rows if r['kind'] != 'synthetic']))

model.to(torch.bfloat16).save_pretrained(args.out)
tokenizer.save_pretrained(args.out)
log(event='saved', out=args.out, seconds=round(time.time() - started))

for name in sorted(os.listdir(args.data)):
    if not (name.startswith('eval-') and name.endswith('.jsonl')):
        continue
    eval_rows = read_jsonl(os.path.join(args.data, name))
    valid = [row for row in eval_rows if row.get('input')]
    begin = time.time()
    scores = predict(model, tokenizer, valid, device)
    log(event='scored', file=name, rows=len(valid), seconds=round(time.time() - begin, 2))
    by_id = {id(row): score for row, score in zip(valid, scores)}
    write_jsonl(os.path.join(args.out, 'scores-' + name[len('eval-'):]),
                [{'id': row['id'], 'text': row['text'], 'label': row['label'], 'valid': row['valid'],
                  'core': row.get('core'), 'isLabel': row.get('isLabel', False), 'score': by_id.get(id(row), 0.0)} for row in eval_rows])
