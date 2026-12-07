"""brainVSS root cause: build the self-contained question for Codex (Astra and Sol). No conclusion of ours goes in:
the mechanism (code excerpts), the measured error classes, 20 failing examples, the owner's three hypotheses.
  python build_pack.py <out.md>"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import json, sys, random, collections, subprocess
ROOT = '/home/salboaie/work/sopworlds/soplang-nlu/'
RC = LOCAL_DATA + '/brainvss/rootcause/'


def lines(path, a, b):
    L = open(ROOT + path).read().split('\n')
    return '\n'.join(L[a - 1:b])


def code(path, a, b, lang='python'):
    return '`%s`, lines %d-%d:\n```%s\n%s\n```\n' % (path, a, b, lang, lines(path, a, b))


def fmt(mv):
    out = []
    for m in mv:
        op = m['op']
        if op == 'open': out.append('open %s@%s' % (m['t'], m['at']))
        elif op == 'coord': out.append('coord@%s gather%s' % (m['at'], m['gather']))
        elif op == 'claim': out.append('claim #%s as %s' % (m['item'], m['key']))
        elif op == 'place': out.append('place:%s' % m['key'])
        elif op == 'close': out.append('close' + ('{' + ','.join('%s=%s' % (k, v) for k, v in m['atoms']) + '}' if m['atoms'] else ''))
        elif op == 'reopen': out.append('reopen%s' % m['chain'])
        else: out.append('point %s->#%s' % (m['key'], m['target']))
    return ' ; '.join(out)


def per_word(o, moves):
    """the moves cut per word: 'word: moves'"""
    out = []; seg = []; p = 0; w = o['words']
    for m in moves:
        seg.append(m)
        if m['op'] == 'place': out.append('%s: %s' % (w[p], fmt(seg))); seg = []; p += 1
    if seg: out.append('<end>: ' + fmt(seg))
    return out


def main():
    D = json.load(open(RC + 'diverge.json')); Gt = json.load(open(RC + 'gates.json')); F = json.load(open(RC + 'fine.json'))
    P = []
    A = P.append
    A("""You are an expert in vector-symbolic architectures (VSA / HRR / FHRR phasors: binding, bundling, cleanup, capacity),
in transition-based and span-based parsing, and in debugging learned systems. You cannot read files or run commands
here: everything you need is in this message. Answer in prose, in English, with exact references to the code excerpts
and the counts below. Be critical: say what the data supports, what it does not, and what further measurement would
settle an open point.

# 1. What is asked

brainVSS E1c is a syntax reader built on a VSA. It reads a message word by word and writes a "circuit": typed wires
(clause, nominal, relation, coordination) with keyed slots; wires hold other wires. On held-out messages it groups words
into wires much worse than another reader, rVSS, which uses the same stars (vectors), the same moves and the same
explicit stack. We want the FUNDAMENTAL CAUSE of E1c's grouping errors (not a list of correlations), and a fix. The
design follows a book ("Meaning as a Path": a route book of drawings that vote, cleanup, a beacon, condensing a closed
wire into a star, gates for open and close, stars held aside). The book is the owner's own and may change; a change to
the design must be stated as a proposal.

Please give:
1. The fundamental cause or causes of the grouping gap between E1c and rVSS, each with the evidence from the counts and
   the code below, and your estimate of how many of the lost messages each one explains.
2. For each of the owner's three hypotheses (section 2): CONFIRMED, REFUTED or UNDECIDED, with the argument and the counts
   or code lines that decide it; if undecided, the exact measurement that would decide it.
3. Anything in the code excerpts that is a defect (a mismatch between what is trained and what is read, a wrong
   normalisation, a leak, an unsupported case), with the lines.
4. One or two concrete fixes, in order of expected gain per effort, with what to measure to know they worked. Say for
   each whether it stays inside the book's design or changes it.

# 2. The owner's hypotheses (to confirm or refute, one by one)

- **H1. Vector cleanup or normalisation may be wrong in reading.** This would make the stack and gate signals noisy.
- **H2. Reading may compose more by bundling than the star compile used for validation does.** The text star compiled
  from the formalisation (the label's circuit) lands close to the correct circuit, which suggests the compile is right.
  So some constellation drawing in reading may add an extra bundle that hurts.
- **H3. Multiple opens or closes at one word may be discovered badly.** Why does rVSS do better: what is different in
  its mechanism (its view, its stack representation, its action set)?

# 3. The setting

Vectors are FHRR phasors, D = 1024: binding is the elementwise product, bundling the sum, `phase` (written
`x / |x|` in the code) brings a sum back to unit modulus, similarity is Re<x, y> / D, cleanup is the nearest item of a
list. "Star" = vector; "constellation" = one wire's bundle; "kind" = a learned soft category of a word (64 kind stars).

**The moves** (shared by both readers; the label's moves come from a static oracle that turns a circuit into moves):
`open` (a wire of a type, with `at` = the key it will take in its holder, or `held` = held aside), `coord` (open a
coordination and gather stars already built as its conjuncts), `claim` (a newly opened wire takes a star held aside,
at a key), `place` (the current word at a key of the wire on top), `close` (the wire on top, with its close atoms:
clause form, relation ambiguity), `reopen` and `point` (rVSS only; E1 does not have them; 114 of 2,581 labels need one).
A stack of open wires is kept explicitly (a Python list) by both readers; the message level is `M`.

The oracle's conventions ("late": every wire opens at its own first evidence):
""")
    A(code('strategies/rvss/hierarchy-checks/v2/oracle2.mjs', 6, 20, 'js'))
    A("The executor of the moves (both readers use this `State`):\n")
    A(code('strategies/rvss/model/core.py', 60, 72))
    A(code('strategies/rvss/model/core.py', 107, 163))
    A("""Per word, the label's moves are: some closes, then opens (with claims), then the place. Counts on the 2,581 held-out
messages ("fresh f", 27,232 words), written C = close, O = open, K = coord, c = claim, P = place, R = reopen, p = point:
`OP` 11,866 words (43.6%), `P` 8,768 (32.2%), `COcP` 1,193, `COP` 1,089, `CP` 1,031, `OOP` 641, `CCOP` 396, `CCCOP` 295,
`CKP` 188, `COOcP` 171, `CCCCOP` 160, `CCOOP` 151, `CCCCCOP` 122, `COOP` 99, `CCCKP` 98, `CCP` 84, `CCCP` 79, `OcP` 79,
`CCCCCKP` 58, ... (110 patterns). By (leading closes, opens) at a word: 0 closes: 8,769 with 0 opens, 12,001 with 1,
650 with 2; 1 close: 1,031 / 2,513 / 336; 2 closes: 85 / 473 / 169; 3+ closes: 130 / 959 / 115.

# 4. rVSS (the reader that works better): its view, its scoring, its action set

One softmax over ALL moves at every step (45 labels: `place:<key>`, `close:<atoms>`, `open:<type>:<at>`, `coord:<at>`,
`claim:<key>`, `reopen`, `point:<key>`; the key a new wire takes in its holder is part of the open label, chosen when
it opens). One close per step; several closes at a word are several steps. Scoring, from its model file:
""")
    A(code('strategies/rvss/model/net.py', 3, 13))
    A("Its view of the state (terms = atom, offset, token; the held-out rVSS uses view version 2, so no condensed stars):\n")
    A(code('strategies/rvss/model/core.py', 205, 252))
    A(code('strategies/rvss/model/core.py', 261, 280))
    A("""Trained by cross-entropy on the oracle's moves (teacher forcing, then roll-in), 8 epochs, kinds from the same window
mechanism as E1 (64 kind stars, a second level, station-HMM posteriors). No lexical identity beyond the kinds.

# 5. brainVSS E1c: how it reads (the decoder)

At every word s, and once after the last word: (1) the close gate of the wire X on top: close, or stay (a binary
decision; if it closes, the wire below becomes the top and its close gate is asked for the same word, and so on);
a closing wire gets its close atoms and its place in the wire below (a key, or held aside) by the route book's cleanup
of its condensed kind star; (2) the open gate of s in the wire on top: nothing, or open a nominal / relation / clause /
coordination (a new wire is offered the stars held aside; a coordination gathers closed stars by a gather gate), then
back to (1); (3) s is placed in the wire on top at the route book's key. The key a wire takes in its holder is chosen
when it CLOSES (rVSS: when it opens). At most 3 opens per word.
""")
    A(code('strategies/brainvss/e1/decode.py', 101, 175))
    A(code('strategies/brainvss/e1/decode.py', 195, 206))
    A("`do_close` (the closing wire's condensed kind star, its close atoms, its place in the wire below):\n")
    A(code('strategies/brainvss/e1/decode.py', 218, 226))
    A(code('strategies/brainvss/e1/decode.py', 249, 271))
    A("`do_open` (trimmed to the plain path: `alt` and `branch_atoms` belong to another experiment):\n")
    A(code('strategies/brainvss/e1/decode.py', 273, 291))
    A(code('strategies/brainvss/e1/decode.py', 295, 300))
    A("The walk over one word:\n")
    A(code('strategies/brainvss/e1/decode.py', 330, 398))
    A("""# 6. brainVSS E1c: the model (what every gate and every key sees)

`core()` scores one context (X = the wire tested, s = the incoming star). `gates` is one vector of 7 numbers read three
ways: [0] close X before s; [1:6] open gate (none, nominal, relation, clause, coordination); [6] gather.
""")
    A(code('strategies/brainvss/e1/model.py', 52, 60))
    A("Kinds (soft cleanup of the word's window against 64 learned kind stars; `kap` is the kind star used everywhere, `pi` its posterior):\n")
    A(code('strategies/brainvss/e1/model.py', 152, 180))
    A(code('strategies/brainvss/e1/model.py', 182, 277))
    A("""# 7. brainVSS E1c: how it is trained (the records)

Teacher forcing on the oracle's moves: every decision of the reader along the label's path is one record with its
context; losses: gate cross-entropies (close: binary; open: 5-way; gather: binary), key cross-entropy of every
placement, close-atom cross-entropy, and the per-wire cosine 1 - cos(C~_X, C*_X) with soft receivers. E1 README, on
the contexts: "contexts as they stand at each decision: members are the longest prefix of the constellation's final
rows already members (B3's leak fix), origins and openers from the state at that moment". The records are written by
`prep.py`: first the label's FINAL tree (wires and their rows = members in order), then a second replay that walks the
words as the reader does:
""")
    A(code('strategies/brainvss/e1/prep.py', 94, 135))
    A(code('strategies/brainvss/e1/prep.py', 137, 182))
    A(code('strategies/brainvss/e1/prep.py', 195, 298))
    A("How a batch of records becomes the context tensors of `core()` (training; `b['wfirst']` = first row of a wire, rows = the final tree's members in order, `nb` = the record's member count):\n")
    A(code('strategies/brainvss/e1/model.py', 286, 371))
    A("The training forward (gates, soft receivers, the reading's constellation C~_X against the compiled C*_X):\n")
    A(code('strategies/brainvss/e1/train.py', 33, 55))
    A(code('strategies/brainvss/e1/train.py', 65, 103))
    A("""E1c = E1 (2 epochs) + 2 epochs fine-tuning (`e1b`) + 1 epoch with the stack parts (`--stack`: G3, G4, G5, `gs`).
3.3 M learned parameters. `consistency.py` checked that the decoder's open-gate scores equal the training forward's on the
label's moves of 5 messages, at the words that are placed (max difference 0.0012). Mean per-wire cosine of the reading's
C~_X to the compiled C*_X under teacher forcing: 0.897 (E1c), 0.77 (e1b), 0.55 (E1, 2 epochs); B1 (keys only, grouping
given) 0.63.

# 8. The measured gap (fresh f: 2,581 messages never trained on by either reader)

Each message at its first failing level (E1c decoded with beam 8; rVSS with beam 4; rVSS's circuits turned into moves by
the same oracle):

| First failing level | held-out rVSS | E1c |
| --- | ---: | ---: |
| wire count wrong | 13.7% (too many 5.7, too few 8.0) | 23.9% (too many 10.0, too few 13.9) |
| same count, boundaries wrong | 12.1% | 15.5% |
| grouping right, a wire type wrong | 0.1% | 0.2% |
| grouping and types right, a key wrong | 0.5% | 2.3% |
| all right | 73.1% | 58.1% |

Other facts: with the label's grouping given, E1's keys reach the goal in 90.6% of messages (rVSS 86.6%). Under teacher
forcing E1c has every move of a message right in 53.4% of messages; free running (greedy) it is exact in 52.1%.

**Teacher forcing, moves right, by family** (a move is right when every record it needs is right; fresh f; the bucket is
the distance in words from the current word to the opener of the wire on top; "end/M" = after the last word, or no wire
open):

| move | bucket | n | E1c | held-out rVSS |
| --- | --- | ---: | ---: | ---: |
| all | all | 66,844 | 0.963 | 0.980 |
| place | all | 27,232 | 0.9735 | 0.9901 |
| close | all | 18,822 | 0.9589 | 0.9752 |
| close | 1 | 3,108 | 0.9768 | 0.9900 |
| close | 2-3 | 4,222 | 0.9408 | 0.9555 |
| close | 4-7 | 2,370 | 0.9371 | 0.9603 |
| close | 8+ | 710 | 0.8803 | 0.9352 |
| close | end/M | 8,412 | 0.9741 | 0.9873 |
| open | all | 18,164 | 0.9606 | 0.9713 |
| open | 2-3 | 3,598 | 0.9405 | 0.9647 |
| open | 4-7 | 1,234 | 0.889 | 0.9084 |
| open | 8+ | 566 | 0.9081 | 0.8887 |
| claim | all | 1,932 | 0.986 | 0.9943 |
| coord | all | 562 | 0.8238 | 0.9235 |
| coord | 1 | 8 | 0.75 | 0.75 |
| coord | 2-3 | 93 | 0.9462 | 0.828 |
| coord | 4-7 | 67 | 0.9104 | 0.791 |
| coord | 8+ | 34 | 0.8529 | 0.8824 |
| coord | end/M | 360 | 0.775 | 0.9806 |
| reopen, point | all | 132 | 0 (not built) | 0.79 |

E1c's own records under teacher forcing: close gate right 97.61% of 34,636 (96.46% where the label closes, 98.10% where
it stays); open gate 99.09% of 48,539 (99.69% where nothing opens, 98.11% where something opens, type included); a closed
wire's place or aside 99.48%; claims 97.88%; close atoms 95.58%; gather 98.49%; word keys 97.87%.

# 9. Where the free-running readings first leave the label (our measurement for this question)

Method: every message's moves are cut per word. The reader is compared with the label word by word on the "skeleton"
(the operations, the types of what opens, which stars are claimed or gathered, whether a closed star is held aside; not
the keys, close atoms or holder key). The first word whose skeleton differs is the first grouping divergence. "Reached"
= words the reader reached with the skeleton still right; hazard = first divergences / reached.

Messages with the whole skeleton right: E1c 1,550 of 2,581 (60.1%), rVSS 1,898 (73.5%). First divergences: E1c 1,031,
rVSS 683.

**By kind of first divergence** (messages):

| Kind | E1c | rVSS |
| --- | ---: | ---: |
""")
    ke, kr = D['e1c_raw']['first skeleton divergence, by kind'], D['rvss']['first skeleton divergence, by kind']
    agg = collections.defaultdict(lambda: [0, 0])
    for k, v in ke.items(): agg[k.split(': ', 1)[1]][0] += v
    for k, v in kr.items(): agg[k.split(': ', 1)[1]][1] += v
    for k, (a, b) in sorted(agg.items(), key=lambda x: -x[1][0]): A('| %s | %d | %d |\n' % (k, a, b))
    A("""
("closes too few" = at this word the reader closes fewer wires than the label; "then the same opens" = after its closes
it opens the same types as the label, so the same material is attached at another level.)

**Hazard by what the label does at the word** (first divergences / words reached, in the words of the message; the
moves after the last word are apart: E1c 29 / 1,579, rVSS 32 / 1,930):

| Label at the word | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
""")
    def hz(tab, keys=None, title=None):
        for b in (keys or sorted(D['e1c_raw']['hazard'][tab])):
            e, r = D['e1c_raw']['hazard'][tab][b], D['rvss']['hazard'][tab][b]
            A('| %s | %d / %d = %.2f%% | %d / %d = %.2f%% | %.2f |\n' % ((title or '%s') % b, e['diverged'], e['reached'], e['hazard_pct'], r['diverged'], r['reached'], r['hazard_pct'],
                                                                      e['hazard_pct'] / max(r['hazard_pct'], 0.01)))
    hz('all', title='all words%.0s')
    hz('closes', title='closes %s wires')
    hz('opens', title='opens %s wires')
    hz('closes_x_opens')
    A("""
| Stack depth before the word | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
""")
    hz('depth', title='%s open wires')
    A("""
| Type of the wire on top | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
""")
    hz('top')
    A("""
**Leading closes at the first divergence, label -> reader** (messages; in the words):

| label -> reader | E1c | rVSS |
| --- | ---: | ---: |
""")
    ce, cr = D['e1c_raw']['leading closes at the first divergence in the words: label -> reader'], D['rvss']['leading closes at the first divergence in the words: label -> reader']
    for k in sorted(set(ce) | set(cr)): A('| %s | %d | %d |\n' % (k, ce.get(k, 0), cr.get(k, 0)))
    A("""
**The close decisions one by one along the label's path.** At a word where the label closes k wires, a reader that closes
one wire at a time takes k + 1 close decisions: "close" for the wires 0..k-1 from the top, then "stay" for wire k. For
every word reached with the skeleton right, each decision is right or wrong for the reader (wrong / asked):

| Decision index at the word, label | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
""")
    def gt(tab, minn=40):
        for cls in sorted(Gt['e1c'][tab]):
            a = Gt['e1c'][tab][cls]; b = Gt['rvss'][tab].get(cls)
            if a['n'] < minn and (b is None or b['n'] < minn): continue
            A('| %s | %d / %d = %.2f%% | %s | %s |\n' % (cls, a['wrong'], a['n'], a['wrong_pct'], '%d / %d = %.2f%%' % (b['wrong'], b['n'], b['wrong_pct']) if b else '-',
                                                    '%.2f' % (a['wrong_pct'] / max(b['wrong_pct'], 0.01)) if b and b['n'] else '-'))
    gt('by index and label')
    A("""
| Index, label, type of the wire asked | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
""")
    gt('by index, label and wire type')
    A("""
| "Stay" decisions: index, and what the word then does | E1c | rVSS | ratio |
| --- | ---: | ---: | ---: |
""")
    gt('stay decisions by index and what the word then does', minn=8)
    A("""
**The label's exact event at the word, sorted by E1c's excess of first divergences over rVSS** (rVSS scaled to E1c's
reach; the 30 largest, then the 6 where rVSS is worse):

| Label's event at the word | E1c | rVSS | excess |
| --- | ---: | ---: | ---: |
""")
    rows = F['rows']
    for r in rows[:30] + rows[-6:]:
        A('| %s | %d / %d = %.1f%% | %d / %d = %.1f%% | %.1f |\n' % (r['event'], r['e1c_diverged'], r['e1c_reached'], r['e1c_hazard_pct'], r['rvss_diverged'], r['rvss_reached'], r['rvss_hazard_pct'], r['excess']))
    A("""
**Words where the label opens a coordination, reached with the skeleton right, by where the coordination opens:**

| The coordination opens in | E1c: skeleton of the word right | rVSS |
| --- | ---: | ---: |
| the message level (after 1-10 closes) | 167 of 173 | 191 of 204 |
| a clause | 0 of 52 | 52 of 66 |
| a relation | 3 of 59 | 68 of 82 |

What E1c does at the 108 failures inside a clause or a relation: in 88 it closes more wires than the label and opens the
coordination higher (mostly at the message level, `coord@top`, gathering a clause); in 12 it closes more wires and opens
no coordination (places the word as conjunction or discourse); in 8 other. rVSS's 28 failures there: 16 close more wires
and open the coordination higher, 12 other. The greedy decode of E1c gives the same picture (3 of 112 right); so do E1cc
(E1c + a coordination drawing: 87% wrong at the "stay" decision before such a coordination) and e1b (no stack parts: 95%).
All label coordinations by where they open: message level 347, inside a clause 95, inside a relation 113, inside a
coordination 1.

**By class of message** (the whole skeleton of the message right):

| Messages | n | E1c | rVSS |
| --- | ---: | ---: | ---: |
| all | 2,581 | 1,550 (60.1%) | 1,898 (73.5%) |
| the label has a coordination opening inside a clause or relation | 199 | 1 (0.5%) | 88 (44.2%) |
| the label needs reopen or point (E1 has no such move) | 114 | 0 | 35 (30.7%) |
| neither of the two | 2,300 | 1,549 (67.3%) | 1,785 (77.6%) |
| neither, and some word closes 2+ wires or opens 2+ wires | 1,260 | 709 (56.3%) | 875 (69.4%) |
| neither, and no such word | 1,040 | 840 (80.8%) | 910 (87.5%) |

**Messages whose skeleton is right but a label is wrong** (first wrong label): E1c 193 (close atoms or holder key 133,
word key 57, claim key 3); rVSS 119 (102, 12, 5).

# 10. Twenty failing messages of E1c (sampled over the kinds of first divergence in proportion to their counts)

For each: the text; the word of the first grouping divergence; the stack before it (bottom to top); the label's moves
and E1c's moves, cut per word (`open T@K` = open a wire of type T that will sit at key K of its holder; `#n` = the n-th
wire opened).
""")
    gold = {}
    for l in open(LOCAL_DATA + '/brainvss/b1/fresh-f.jsonl'):
        o = json.loads(l); gold[o['text']] = o
    dec = {}
    for l in open(LOCAL_DATA + '/brainvss/e1/decode/e1c-s1-fresh-f-b8n-decoded.jsonl'):
        o = json.loads(l); dec[o['text']] = o
    rws = [json.loads(l) for l in open(RC + 'diverge.e1c_raw.rows.jsonl')]
    by = collections.defaultdict(list)
    for r in rws: by[r['kind']].append(r)
    quota = {k: int(20 * len(v) / len(rws)) for k, v in by.items()}
    for k in sorted(by, key=lambda k: -(20 * len(by[k]) / len(rws) - quota[k]))[:20 - sum(quota.values())]: quota[k] += 1     # largest remainders
    rnd = random.Random(20261130); n = 0
    for kind, q in sorted(quota.items(), key=lambda x: -x[1]):
        cand = [r for r in by[kind] if 5 <= r['n'] <= 22]
        for r in rnd.sample(cand, min(q, len(cand))):
            n += 1
            o = gold[r['text']]; w = o['words']; p = r['p']
            A('\n**Example %d** (%s). Text: "%s". First divergence at word %d: %s. Stack before: %s.\n' % (
                n, kind, r['text'], p + 1, '"' + w[p] + '"' if p < len(w) else 'after the last word', ' > '.join(r['stack']) or '(empty)'))
            A('- label: ' + ' | '.join(per_word(o, o['moves'])) + '\n')
            A('- E1c:   ' + ' | '.join(per_word(o, dec[r['text']]['moves'])) + '\n')
    A("""
# 11. Reminder of what to return

The fundamental cause(s) with evidence and the share of the gap each explains; a verdict on H1, H2 and H3 (confirmed,
refuted, undecided) with the deciding counts or code lines; any defect you see in the code excerpts, with lines; one or
two fixes ranked by gain per effort, each marked as inside the book's design or as a proposed change to it, with the
measurement that would show it worked.
""")
    open(sys.argv[1], 'w').write(''.join(P))
    print(len(''.join(P)), 'chars', n, 'examples')


if __name__ == '__main__':
    main()
