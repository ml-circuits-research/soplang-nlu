"""Step 1 of the pretraining corpus of syntacticSegmenter (plan step 9): plain documents from permissive sources already
on disk, with every source id that an evaluation or a real-text set uses left out. Run with python -I and PyArrow
(the project's Python, ~/nlp-venv, has it). The documents are then cut, tokenised and filtered by evaluation text by
pretrain-corpus.mjs.

Sources (all read locally from Parquet; nothing is downloaded and no dataset script is run):
  wildchat  WildChat-1M (allenai, revision 7d6490e, ODC-BY 1.0), all 14 shards: every English user and assistant turn of
            a conversation that is English, not toxic, not redacted. Checksums against the Hugging Face tree. Read from
            $SOP_NLU_LOCAL_DATA/sources/wildchat/ (the shards and tree.json; $SOP_NLU_LOCAL_DATA/sources/README.md), or SOP_NLU_WILDCHAT.
  oasst2    OpenAssistant oasst2 (Apache-2.0), train split only: every English message not deleted, of a tree with no
            message held by an evaluation or real-text set.
  gsm8k     GSM8K main (MIT), train split only: question and answer (calculator annotations <<...>> removed).

Left out by source id (whole conversation / tree / row):
  - WildChat conversations whose hash falls in the evaluation bucket of the real-turn split (webmeet-dataset
    tools/real-turns/select.py: sha256('official-real-2\\0wildchat\\0<hash>')[:8] mod 10 == 0), on every shard;
  - oasst2 validation (the real-turn evaluation split), GSM8K test (its evaluation split);
  - every 32-hex id, UUID and GSM8K row id ('train/N') written anywhere in the evaluation and real-text folders
    (webmeet-dataset nlu/, syntax/train/general/real-*; soplang-nlu $SOP_NLU_RUNS/*official*, *benchmark*,
    *public-prompts*, *real-segments-dev*, 2026-12-05-qa-formaliser): the measured real segments come from these turns.

  ~/nlp-venv/bin/python -I strategies/syntactic-segmenter/pretrain-extract.py --out $SOP_NLU_LOCAL_DATA/segmenter-pretrain/docs
Output: <out>/<source>.jsonl rows {src, group, id, role, text}; <out>/extract-stats.json.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../lib'))
from local_paths import LOCAL_DATA, RUNS  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, hashlib, json, os, re, sys, time
from pathlib import Path
import pyarrow.parquet as pq

HERE = Path(__file__).resolve().parent
NLU = HERE.parents[1]
DATA = NLU.parent / 'webmeet-dataset'
WILDCHAT = Path(os.environ.get('SOP_NLU_WILDCHAT') or Path(LOCAL_DATA) / 'sources/wildchat')
REAL = Path(LOCAL_DATA) / 'official/real-import'

HEX = re.compile(r'(?<![0-9a-f])[0-9a-f]{32}(?![0-9a-f])')
UUID = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')
GSM = re.compile(r'(?<![\w/])(train|test)/(\d+)(?!\d)')


def ref_dirs():
    ev = Path(RUNS)
    # every folder named eval of the dataset (the rule of lib/dataset-paths.mjs), the real-text sets, the held-out
    # run folders of SOP_NLU_RUNS (HELD_OUT_OUTSIDE of lib/dataset-paths.mjs)
    out = [DATA / 'syntax/eval', DATA / 'semantic-goal/eval'] + sorted(p for p in (DATA / 'syntax/train/general').iterdir() if p.name.startswith('real-'))
    out += sorted(p for p in ev.iterdir() if re.search(r'official|benchmark|public-prompts|real-segments-dev', p.name))
    out.append(ev / '2026-12-05-qa-formaliser')
    return out


def scan_ids():
    """every id string in the evaluation and real-text folders"""
    hexes, uuids, gsm = set(), set(), set()
    nfiles = 0
    for d in ref_dirs():
        for p in d.rglob('*'):
            if not p.is_file() or p.suffix not in ('.json', '.jsonl', '.csv', '.tsv', '.pending', '.md', '.txt'): continue
            if p.stat().st_size > 400e6: continue
            t = p.read_text(errors='replace'); nfiles += 1
            hexes.update(HEX.findall(t)); uuids.update(UUID.findall(t))
            if 'gsm8k' in t or 'gsm8k' in str(p): gsm.update(f'{a}/{b}' for a, b in GSM.findall(t))
    return hexes, uuids, gsm, nfiles


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 22), b''): h.update(b)
    return h.hexdigest()


def eval_bucket(conv):
    return int(hashlib.sha256('\0'.join(['official-real-2', 'wildchat', conv]).encode()).hexdigest()[:8], 16) % 10 == 0


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', required=True); ap.add_argument('--no-checksum', action='store_true')
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    hexes, uuids, gsm, nfiles = scan_ids()
    st = dict(id_scan=dict(files=nfiles, hex_ids=len(hexes), uuids=len(uuids), gsm8k_rows=len(gsm), dirs=[str(d) for d in ref_dirs()]))
    print('ids', st['id_scan'], f'{time.time()-t0:.0f}s', flush=True)

    # ---- WildChat-1M ----
    tree = {Path(x['path']).name: x['lfs']['oid'] for x in json.load(open(WILDCHAT / 'tree.json')) if x['path'].endswith('.parquet')}
    c = dict(conversations=0, kept_conversations=0, eval_bucket=0, id_in_sets=0, not_english_or_flagged=0, turns=0)
    with open(out / 'wildchat.jsonl', 'w') as f:
        for p in sorted(WILDCHAT.glob('train-*.parquet')):
            if not a.no_checksum: assert sha256(p) == tree[p.name], f'checksum {p.name}'
            for batch in pq.ParquetFile(p).iter_batches(batch_size=500, columns=['conversation_hash', 'conversation', 'language', 'toxic', 'redacted']):
                for r in batch.to_pylist():
                    c['conversations'] += 1; h = r['conversation_hash']
                    if eval_bucket(h): c['eval_bucket'] += 1; continue
                    if h in hexes: c['id_in_sets'] += 1; continue
                    if r['language'] != 'English' or r['toxic'] or r['redacted']: c['not_english_or_flagged'] += 1; continue
                    c['kept_conversations'] += 1
                    for k, t in enumerate(r['conversation']):
                        if t['language'] != 'English' or t['toxic'] or t['redacted'] or not (t['content'] or '').strip(): continue
                        c['turns'] += 1
                        f.write(json.dumps(dict(src='wildchat', group=h, id=f'{h}/{k}', role=t['role'], text=t['content'])) + '\n')
            print(p.name, c, f'{time.time()-t0:.0f}s', flush=True)
    st['wildchat'] = dict(c, licence='ODC-BY-1.0', source='https://huggingface.co/datasets/allenai/WildChat-1M (revision 7d6490e, 14 shards)')

    # ---- oasst2 ----
    c = dict(messages=0, trees=0, trees_in_sets=0, kept=0)
    rows = []
    for b in pq.ParquetFile(REAL / 'oasst2/train-00000-of-00001-88ba0162028a73fc.parquet').iter_batches(batch_size=2000):
        rows += b.to_pylist()
    bad = {r['message_tree_id'] for r in rows if r['message_id'] in uuids or r['message_tree_id'] in uuids or (r.get('parent_id') or '') in uuids}
    trees = {r['message_tree_id'] for r in rows}
    c['messages'] = len(rows); c['trees'] = len(trees); c['trees_in_sets'] = len(bad)
    with open(out / 'oasst2.jsonl', 'w') as f:
        for r in rows:
            if r['message_tree_id'] in bad or r['lang'] != 'en' or r['deleted'] or not (r['text'] or '').strip(): continue
            c['kept'] += 1
            f.write(json.dumps(dict(src='oasst2', group=r['message_tree_id'], id=r['message_id'], role=r['role'], text=r['text'])) + '\n')
    st['oasst2'] = dict(c, licence='Apache-2.0', source='https://huggingface.co/datasets/OpenAssistant/oasst2 (revision 179dd21, train split)')
    print('oasst2', c, flush=True)

    # ---- GSM8K ----
    c = dict(rows=0, in_sets=0, kept=0)
    with open(out / 'gsm8k.jsonl', 'w') as f:
        pos = 0
        for b in pq.ParquetFile(REAL / 'gsm8k/train-00000-of-00001.parquet').iter_batches(batch_size=2000):
            for r in b.to_pylist():
                key = f'train/{pos}'; pos += 1; c['rows'] += 1
                if key in gsm: c['in_sets'] += 1; continue
                c['kept'] += 1
                ans = re.sub(r'<<[^>]*>>', '', r['answer']).split('####')[0].strip()
                f.write(json.dumps(dict(src='gsm8k', group=key, id=key + '/q', role='question', text=r['question'])) + '\n')
                f.write(json.dumps(dict(src='gsm8k', group=key, id=key + '/a', role='answer', text=ans)) + '\n')
    st['gsm8k'] = dict(c, licence='MIT', source='https://huggingface.co/datasets/openai/gsm8k (revision 740312a, main, train split)')
    print('gsm8k', c, flush=True)
    st['seconds'] = round(time.time() - t0)
    json.dump(st, open(out / 'extract-stats.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
