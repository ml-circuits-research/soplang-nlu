#!/usr/bin/env python3
"""Search the brainVSS training messages (distill21s) together with their labels.

distill21s.jsonl holds the training messages as moves (no circuit text). `build` joins every message, by its text,
with its row in webmeet-dataset/syntax/train/ (the label as it stands there now) and writes one jsonl:
{text, file, words, gaps, sop, sop2, acc}. `q` counts the messages whose text matches a regex and, optionally,
whose label matches (or does not match) another regex, and prints samples with the label in compact form.

  python3 strategies/brainvss/e1/rootcause/train_search.py build
  python3 strategies/brainvss/e1/rootcause/train_search.py q --text '\\bwhat\\b.*\\blike\\s*[?.]?$' \\
      --sop 'marker="like"' -n 3
  python3 strategies/brainvss/e1/rootcause/train_search.py q --words '^(um|uh|umm)$'      # a word matches
  python3 strategies/brainvss/e1/rootcause/train_search.py q --text ... --by-file           # counts per folder

Regexes are Python, case-insensitive unless --case. --sop/--nosop are tried on the primary label only.
"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import argparse, collections, csv, json, os, re, sys

ROOT = '/home/salboaie/work/sopworlds/soplang-nlu'
DIST = LOCAL_DATA + '/rvss/model/distill21s.jsonl'
DATA = '/home/salboaie/work/sopworlds/webmeet-dataset/syntax/train/'
OUT = LOCAL_DATA + '/brainvss/rootcause128/train-labels.jsonl'


def build(a):
    csv.field_size_limit(10 ** 9)
    need = collections.defaultdict(list)
    for l in open(DIST):
        r = json.loads(l)
        need[r['file']].append(r)
    os.makedirs(os.path.dirname(a.out), exist_ok=True)
    n = miss = 0
    with open(a.out, 'w') as o:
        for f, lst in need.items():
            p = DATA + f
            rows = {r['text']: r for r in csv.DictReader(open(p, newline=''))} if os.path.exists(p) else {}
            for r in lst:
                x = rows.get(r['text'])
                if x is None:
                    miss += 1
                    continue
                o.write(json.dumps({'text': r['text'], 'file': f, 'words': r['words'], 'gaps': r['gaps'],
                                    'sop': x['sop'], 'sop2': x.get('sop2') or '', 'acc': x['accepted_by']}) + '\n')
                n += 1
    print(f'{n} written, {miss} not found in the dataset', file=sys.stderr)


def compact(s):
    return ' | '.join(re.sub(r'^@\S+ syntax\.', '', x) for x in s.split('\n'))


def q(a):
    fl = 0 if a.case else re.I
    t = re.compile(a.text, fl) if a.text else None
    w = re.compile(a.words, fl) if a.words else None
    s = re.compile(a.sop, fl) if a.sop else None
    ns = re.compile(a.nosop, fl) if a.nosop else None
    hit = lab = 0
    shown = []
    byf = collections.Counter()
    for l in open(a.data):
        r = json.loads(l)
        if t and not t.search(r['text']):
            continue
        if w and not any(w.search(x) for x in r['words']):
            continue
        hit += 1
        if s and not s.search(r['sop']):
            continue
        if ns and ns.search(r['sop']):
            continue
        lab += 1
        byf['/'.join(r['file'].split('/')[:2])] += 1
        if len(shown) < a.n:
            shown.append(r)
    print(f'text matches: {hit}; with label condition: {lab}')
    if a.by_file:
        for k, v in byf.most_common(15):
            print(f'  {v:7d} {k}')
    for r in shown:
        print(f'- {r["text"]}\n    [{r["file"]} {r["acc"]}] {compact(r["sop"])}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    sp = ap.add_subparsers(dest='cmd', required=True)
    b = sp.add_parser('build'); b.add_argument('--out', default=OUT)
    x = sp.add_parser('q')
    x.add_argument('--text'); x.add_argument('--words'); x.add_argument('--sop'); x.add_argument('--nosop')
    x.add_argument('-n', type=int, default=3); x.add_argument('--case', action='store_true')
    x.add_argument('--by-file', action='store_true'); x.add_argument('--data', default=OUT)
    a = ap.parse_args()
    build(a) if a.cmd == 'build' else q(a)
