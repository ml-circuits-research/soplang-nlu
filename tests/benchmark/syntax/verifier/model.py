"""Shared parts of the verifier: tokenizing (message, circuit) pairs, batching by length, scoring."""
import json
import torch

# torch 2.14 sends some operations (the batched outer product of ModernBERT's rotary embedding) to Triton kernels
# that are compiled with the Python headers, which this machine lacks; the plain kernels are used instead.
try:
    from torch._native import registry as _native_registry
    _native_registry.deregister_op_overrides(disable_dsl_names='triton')
except (ImportError, AttributeError):
    pass

BASE = 'answerdotai/ModernBERT-base'
MAX_TOKENS = 1024


def read_jsonl(path):
    with open(path) as handle:
        return [json.loads(line) for line in handle if line.strip()]


def write_jsonl(path, rows):
    with open(path, 'w') as handle:
        for row in rows:
            handle.write(json.dumps(row, ensure_ascii=False) + '\n')


def encode(tokenizer, rows, max_tokens=MAX_TOKENS):
    """Token ids of every pair: the message first, the circuit second; the circuit is cut when the pair is too long."""
    encoded = tokenizer([row['text'] for row in rows], [row['input'] for row in rows],
                        truncation='only_second', max_length=max_tokens)
    return encoded['input_ids']


def batches(ids, token_budget, shuffle=False, generator=None):
    """Lists of indexes whose padded size stays under token_budget, made from rows sorted by length."""
    order = sorted(range(len(ids)), key=lambda index: len(ids[index]))
    if shuffle:
        # sort inside large random chunks, so batches are of similar lengths but vary between epochs
        perm = torch.randperm(len(ids), generator=generator).tolist()
        chunks = [perm[start:start + 4096] for start in range(0, len(perm), 4096)]
        order = [index for chunk in chunks for index in sorted(chunk, key=lambda index: len(ids[index]))]
    groups, current, longest = [], [], 0
    for index in order:
        longest_now = max(longest, len(ids[index]))
        if current and longest_now * (len(current) + 1) > token_budget:
            groups.append(current)
            current, longest_now = [], len(ids[index])
        current.append(index)
        longest = longest_now
    if current:
        groups.append(current)
    if shuffle:
        perm = torch.randperm(len(groups), generator=generator).tolist()
        groups = [groups[index] for index in perm]
    return groups


def collate(ids, group, pad_id, device):
    longest = max(len(ids[index]) for index in group)
    input_ids = torch.full((len(group), longest), pad_id, dtype=torch.long)
    mask = torch.zeros((len(group), longest), dtype=torch.long)
    for row, index in enumerate(group):
        input_ids[row, :len(ids[index])] = torch.tensor(ids[index])
        mask[row, :len(ids[index])] = 1
    return input_ids.to(device), mask.to(device)


@torch.no_grad()
def predict(model, tokenizer, rows, device, token_budget=32768, dtype=torch.bfloat16):
    """P(acceptable) for every row {text, input}."""
    model.eval()
    ids = encode(tokenizer, rows)
    scores = [None] * len(rows)
    use_autocast = device.type == 'cuda' or dtype == torch.bfloat16
    for group in batches(ids, token_budget):
        input_ids, mask = collate(ids, group, tokenizer.pad_token_id, device)
        with torch.autocast(device_type=device.type, dtype=dtype, enabled=use_autocast):
            logits = model(input_ids=input_ids, attention_mask=mask).logits[:, 0]
        for index, value in zip(group, torch.sigmoid(logits.float()).tolist()):
            scores[index] = value
    return scores
