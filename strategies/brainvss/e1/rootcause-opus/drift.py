"""brainVSS E1 root cause (Opus): do the training labels themselves disagree on boundaries for the same local pattern?
(owner's question, 2026-11-30). Over E1's training labels (rVSS distill19s, the messages E1 trains on: fresh-f texts
excluded), by label origin (judge / written / spacy / agreement):

1. Boundary outcome at a word = (closes before it, capped at 3; the types it opens). For every local pattern with at
   least 20 occurrences, the share of occurrences whose outcome is not the pattern's majority outcome (the error a
   reader that sees only that pattern cannot avoid). Patterns: (previous word, punctuation between, word), lowercased,
   digits mapped to 0; and the wider (two words before, punctuation, word, next word). Context outside the pattern
   legitimately changes outcomes, so this is an upper bound on convention drift, compared across origins.
2. Two known conventions, counted directly (labels replayed with rVSS's State):
   - a message with sentence punctuation (. ? !) between two of its words, read as one top wire over both sentences
     versus split into several top wires;
   - a clock time followed by am/pm ("5 PM", "10:30 am"): the am/pm word in the same wire as the number or not.
  python drift.py <distill19s.jsonl> <fresh-f gold.jsonl> <out.json>
"""
import json, re, sys, collections
sys.path.insert(0, '/home/salboaie/work/sopworlds/soplang-nlu/strategies/rvss/model')
from core import State

excl = {' '.join(json.loads(l)['text'].lower().split()) for l in open(sys.argv[2])}
norm = lambda w: re.sub(r'\d', '0', w.lower())
P2 = collections.defaultdict(collections.Counter); P4 = collections.defaultdict(collections.Counter)
conv = collections.Counter(); n_msgs = collections.Counter()
TIME = re.compile(r'^\d{1,2}(:\d\d)?$'); AMPM = {'am', 'pm', 'a.m.', 'p.m.'}
for line in open(sys.argv[1]):
    o = json.loads(line)
    if ' '.join(o['text'].lower().split()) in excl: continue
    org = o.get('origin', '?'); n_msgs[org] += 1
    words, gaps, moves = o['words'], o['gaps'], o['moves']; n = len(words)
    outc = []; closes = 0; opens = []
    for mv in moves:
        if mv['op'] == 'close' and not opens: closes += 1
        elif mv['op'] in ('open', 'coord'): opens.append(mv.get('t', 'coordination'))
        elif mv['op'] == 'place':
            outc.append((min(closes, 3), tuple(opens))); closes = 0; opens = []
    if len(outc) != n: continue
    for i in range(1, n):
        P2[(org, norm(words[i - 1]), gaps[i][:2], norm(words[i]))][outc[i]] += 1
        P4[(org, norm(words[i - 2]) if i >= 2 else '^', norm(words[i - 1]), gaps[i][:2], norm(words[i]), norm(words[i + 1]) if i + 1 < n else '$')][outc[i]] += 1
    multi = any(re.search(r'[.?!]', gaps[i]) for i in range(1, n))
    tm = [i for i in range(n - 1) if TIME.match(words[i]) and words[i + 1].lower() in AMPM]
    if not multi and not tm: continue
    S = State(words, gaps)
    try:
        for mv in moves: S.apply(mv)
    except Exception: continue
    if multi:
        conv[(org, 'multi-sentence message: one top wire' if len(S.M.children) == 1 else 'multi-sentence message: several top wires')] += 1
    if tm:
        wire_of = {}
        for h, nd in S.nodes.items():
            for p, _ in nd.words: wire_of[p] = h
        for i in tm:
            conv[(org, 'clock time + am/pm: same wire' if wire_of.get(i) == wire_of.get(i + 1) else 'clock time + am/pm: different wires')] += 1


def drift(P, minn=20):
    out = {}
    for org in sorted(n_msgs):
        tot = mino = pats = 0
        for k, c in P.items():
            if k[0] != org: continue
            s = sum(c.values())
            if s < minn: continue
            tot += s; mino += s - max(c.values()); pats += 1
        out[org] = {'patterns': pats, 'words in them': tot, 'minority outcome %': round(100 * mino / tot, 2) if tot else None}
    return out


res = {'messages by origin': dict(n_msgs),
       '1. minority boundary outcome within a pattern (>= 20 occurrences)': {
           '(previous word, punctuation, word)': drift(P2), '(two words before, punctuation, word, next word)': drift(P4)},
       '2. conventions': {f'{k[0]} | {k[1]}': v for k, v in sorted(conv.items())}}
# the most mixed frequent wide patterns among judged labels
mixed = []
for k, c in P4.items():
    s = sum(c.values())
    if s >= 30 and k[0] in ('judge', 'written'):
        mixed.append((round(1 - max(c.values()) / s, 3), s, ' '.join(map(str, k[1:])), [(str(o), v) for o, v in c.most_common(3)]))
mixed.sort(key=lambda x: -x[0] * x[1])
res['most mixed wide patterns in judged/written labels (share not majority, n, pattern, top outcomes)'] = mixed[:25]
json.dump(res, open(sys.argv[3], 'w'), indent=1); print(json.dumps(res, indent=1)[:6000])
