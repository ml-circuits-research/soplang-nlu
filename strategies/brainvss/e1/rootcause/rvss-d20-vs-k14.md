# Why rVSS d20 reads 8 points better than brainVSS k14 on the same training data

Kind: Explanation. Date: 2026-12-01.

Two learned step-by-step readers were trained on the same labelled messages and read the same official benchmark
sample. They got different scores:

- **rVSS d20.** rVSS is the trained vector-symbolic reader of `strategies/rvss`. "d20" is its training set, and the
  model is `vsa2k2hmm-d20-e8`: 8 epochs. Its reader is `rvss-d20`, and it reached **GOAL 88.7%**.
- **brainVSS k14.** brainVSS E1 is the book's reader made recursive (`strategies/brainvss/e1`). The model is
  `v7c-k14`: 14 training stages, the last five on records v7. Its reader is `brainvss-k14`, and it reached **GOAL
  80.9%**.

GOAL is the share of messages with an acceptable circuit. The benchmark is `docs/results/2026-11-30-official-1/`:
1,600 messages, one reading per message. This page asks where the 124 messages of difference lie and which design
differences explain them. It builds on [k14-official-errors.md](k14-official-errors.md) (the error types of brainVSS's
287 rejections), [../ROOT-CAUSE.md](../ROOT-CAUSE.md) and [../PLATEAU.md](../PLATEAU.md).

## Bottom line

- **The data are not the cause.** Both readers trained on exactly the same 777,075 texts, and the origins of their
  labels are the same. In both, judge and written labels have loss weight 3 and the others weight 1.
- **The decoding is not the cause.** rVSS reads with a beam of 4 and brainVSS reads greedily. Beam search changes
  brainVSS's first reading by only 0.1 points, and it changed rVSS by 0.4 points when it was measured.
- **Exposure to its own errors is not the cause.** Both readers are trained only with teacher forcing: every decision
  is trained on the label's own state, never on the reader's.
- **The gap is in the single decisions.** Under teacher forcing, brainVSS gets 1.3 to 2.5 times as many decisions
  wrong as rVSS, in every family of decisions. A message has about 26 decisions, so the errors add up. That is why the
  gap is small on short messages and large on long ones:
  - 1-5 words: brainVSS 90.7%, rVSS 93.7%.
  - 11-20 words: brainVSS 62.5%, rVSS 79.4%.
  - 21-40 words: brainVSS 23.9%, rVSS 46.3%.
- **Four candidate causes remain.** In order:
  1. brainVSS had less training on the full set, and its dev curve is still rising.
  2. Its loss gives rare decisions as much weight as frequent ones.
  3. Its decisions are scored by a small read-out, where rVSS scores every move against prototypes over its whole view.
  4. Its word-key and clause-form decisions see less of the following words.

  Section 3 gives one GPU experiment of at most about 3 hours for each.

## 1. Message by message

The levels were computed with the code of `run-official.mjs` (`report()`), through
`$SOP_NLU_LOCAL_DATA/brainvss/d20-vs-k14/extract.mjs`. That script is `../k14-errors/extract.mjs` with `rvss-d20` added. It
reproduces the README exactly:

| Reader | Accepted | Rejected | No circuit | Waiting |
| --- | ---: | ---: | ---: | ---: |
| `brainvss-k14` | 1,295 | 287 | 12 | 6 |
| `rvss-d20` | 1,419 | 174 | 6 | 1 |

The cross-table is made by `tab.py` in the same folder. "Right" means accepted (L8, L9 or L10). "Wrong" means
rejected, no circuit, or still waiting for a judge.

| | Messages |
| --- | ---: |
| both right | **1,246** |
| only rVSS right | **173** (brainVSS rejected 163, no circuit 7, waiting 3) |
| only brainVSS right | **49** (rVSS rejected 47, no circuit 2) |
| both wrong | **132** |

The net difference is 124 messages (173 − 49), the 7.8 points of GOAL.

### Only rVSS right (173), by error type

These are brainVSS's error types from [k14-official-errors.md](k14-official-errors.md). The type is the main mistake
that the judge named in brainVSS's circuit.

| Type | Only rVSS right | Of brainVSS's rejections of that type |
| --- | ---: | ---: |
| C. Verb read as a noun, or a noun read as a verb | **39** | 79 |
| A. Verb chain: the auxiliary or the copula ("is", "has", "do") taken as the main verb | **29** | 43 |
| E. Grouping inside a nominal (compounds, names, numbers, times) | **20** | 32 |
| H. Embedded clause missing or untied | 13 | 23 |
| B. Clause form (question, statement, command) | 13 | 24 |
| D. Attachment of a preposition phrase | 12 | 27 |
| F. Coordination scope | 12 | 19 |
| G. Fronted question word or stranded preposition | 12 | 16 |
| I. Hesitations and self-corrections | 9 | 18 |
| K. Subject and complement swapped | 3 | 3 |
| J. Wires in a wrong order | 1 | 3 |
| brainVSS gave no circuit (L0) / judge still waiting | 7 / 3 | |

rVSS reads right two thirds of brainVSS's verb-chain errors (A, 29 of 43) and about half of its verb/noun (C) and
nominal-grouping (E) errors. These three types make up 88 of the 173 messages. Each depends on a word that comes
**after** the decision. At "is" in "is it raining outside", the auxiliary-or-verb key is chosen before "raining" is
reached. In "google shuffle playlist", whether "shuffle" opens a clause depends on "playlist". In "remove the candle
stick", the head is the last word of the compound. Some judge notes, shortened:

| Type | Message | Why brainVSS's circuit was rejected |
| --- | --- | --- |
| C | "tell me joke" | "joke" made the verb of a second clause |
| C | "google shuffle playlist" | the command lost: the whole message read as a nominal fragment |
| A | "is it raining outside" | "is" kept as the verb, and "raining" made a separate nonfinite clause |
| A | "Who are jake's reports?" | a fragment with an auxiliary, not a clause with the verb "are" |
| E | "remove the candle stick" | "candle" and "stick" not one nominal |
| H | "make the sky rain" | the clause of "rain" lost |
| B | "The plate could be blue?" | a question written as a statement |

Judge grades of brainVSS's 163 rejected circuits in this group:

- L1 (the main clause structure is wrong): 78.
- L3 (a wrong attachment or key): 73.
- Other grades: 12.

Both kinds of mistake count, not only one.

The types of the 132 messages that both readers get wrong are spread differently. Verb/noun (C) leads with 40, and 27
of those are nvbench. Attachment (D) has 15. Clause form (B) and hesitations (I) have 11 and 9. These are mostly
mistakes that neither reader has learned.

### By corpus

| Corpus | Messages | brainVSS right | rVSS right | Only rVSS | Only brainVSS | Both wrong |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| massive (voice assistant) | 410 | 337 | 369 | 43 | 11 | 30 |
| banking77 (bank customer questions) | 171 | 124 | 151 | **31** | 4 | 16 |
| smcalflow (calendar dialogue) | 258 | 220 | 240 | 26 | 6 | 12 |
| presto (requests with hesitations) | 279 | 238 | 254 | 23 | 7 | 18 |
| nvbench (chart requests) | 90 | 30 | 45 | 20 | 5 | **40** |
| mtop (assistant requests) | 199 | 176 | 175 | 12 | **13** | 11 |
| magicbrush (image editing) | 139 | 127 | 137 | 11 | 1 | 1 |
| taskmaster-1 (dialogue turns) | 54 | 43 | 48 | 7 | 2 | 4 |

The gap is spread over every corpus except mtop, where the two readers are level. banking77 shows the largest gap for
its size (+27 net on 171 messages). Of its 31 "only rVSS" messages, 10 are verb chains such as "has not arrived" and "am
still waiting". nvbench is weak for both readers: 40 of its 90 messages are wrong in both, which points to missing data
rather than to the reader.

The 13 mtop messages that only brainVSS reads right are mostly commands that begin with a verb that looks like a noun:
"dial Gregory right away", "activate timer for 25 minutes", "Ignore calls after 11pm", "rsvp no to the third event".
rVSS puts these verbs in a fragment. brainVSS has a learned table of evidence per word (`--lex 5`, `--kind-lex 5`),
and rVSS has none (`lex: False` in its saved arguments). This is the one place where brainVSS's design visibly wins.

### By length

| Words | Messages | brainVSS right | rVSS right | Only rVSS | Only brainVSS | Both wrong | Net |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1-5 | 364 | 330 (90.7%) | 341 (93.7%) | 24 | 13 | 10 | +11 |
| 6-10 | 865 | 761 (88.0%) | 807 (93.3%) | 68 | 22 | 36 | +46 |
| 11-20 | 301 | 188 (62.5%) | 239 (79.4%) | 61 | 10 | 52 | **+51** |
| 21-40 | 67 | 16 (23.9%) | 31 (46.3%) | 19 | 4 | 32 | +15 |
| 41+ | 3 | 0 | 1 | 1 | 0 | 2 | +1 |

Median length:

| Group | Median length (words) |
| --- | ---: |
| only rVSS right | 10 |
| only brainVSS right | 7 |
| both right | 7 |
| both wrong | 13 |

Messages of more than 10 words are 23% of the sample but 54% of the net gap (67 of 124). This is what a higher error
rate on each decision looks like once the errors add up over a message.

### Is the right reading in brainVSS's beam?

The n-best re-decode of [k14-official-errors.md](k14-official-errors.md) used beam 8 and kept up to 8 readings
(`../k14-errors/nbest-check.json`). Here is where the first known-acceptable reading stood for the 163 "only rVSS"
messages that brainVSS got rejected:

| Position of the first known-acceptable reading | Messages |
| --- | ---: |
| 1st | 19 |
| 2nd | 35 |
| 3rd | 17 |
| 4th-8th | 21 |
| not among the 8 | 71 |

For the 124 "both wrong" messages it had, only 24 were in the top 3. So for about 70 of the gap's messages, brainVSS
ranks an acceptable reading second or third: it is close, but it loses that decision. For about 70 more, no acceptable
reading is among its 8 at all.

## 2. Where the two designs differ

| Aspect | rVSS d20 | brainVSS k14 | Can it explain the gap? |
| --- | --- | --- | --- |
| **Training texts** | `d20a,b,c,p` arrays: 777,024 messages (51 dropped as "bad" by `prep.py`) | `v7/train`: 777,075 messages (`prep-train.log`: 782,655 lines, 0 dropped; 5,580 set aside as its dev split, sha1(text) mod 100 = 0) | **No.** The 777,075 texts outside brainVSS's dev split are exactly the texts of rVSS's export (checked by text): no text in one set is missing from the other |
| Origins in training | judge 334,027, written 150,481, agreement 136,603, pick 109,700, codex 45,656, plausible 608 | the same counts | No |
| Loss weight per origin | `train.py` `WEIGHT`: judge = written = 3, the rest 1. Recipe "a" gave no `--origin-weight`, so codex (code 6) and pick (code 7) are 1 | `prep.py` line 581: 3 for judge and written, else 1 | No: the same |
| Moves | the oracle's moves (`oracle2.mjs`: open, coord, claim, place, close with its atoms, reopen, point) as **48 joint labels** such as `open:nominal:complement`, `close:form=declarative` or `place:head`. **One softmax over all legal labels** at each step (`net.py` `Pr`, `train.py` `forward`) | the same oracle moves, replayed with rVSS's own state machine (`prep.py` imports `core.State`), but **split into separate gates** taken in order at each word: CLOSE (yes or no, once per level), OPEN (nothing or one of four types, plus reopen), CLAIM, then PLACE (the word's key, among 17 keys masked by the wire's domain); FORM (the clause form or the relation's ambiguity) when a wire closes; CHILD (where a closed wire goes) | Possibly (H4): each gate commits before the later gates are scored, and their scores are not on a common scale |
| What a decision sees | a view (`core.py` `State.view`, view 2): the words p−3…p+4, each bound to its learned kind and its offset; the gaps (punctuation); position and words left; the open wire (its opener, its last 6 words with their keys and offsets, last 5 children, filled keys, size); the parent wire; the grandparent's opener and last 2 words; up to 6 items held aside; the last closed wire and its status; **the last two moves** and the moves since the last placed word; stack depth and the types of its top 3. Three parts are also bound to the incoming word's kind | gates (`model.py` `core`, `stack_gates`): a linear map `gl` over the incoming star's kind posterior, the current word's kind, X's type, the empty keys of X, the number held aside, rank and two distances; two key-value memories over the pair codes (opener, incoming) and (previous member, incoming); and with `--stack`, summaries of X, its holder and the next ancestor (type, opener, last member, last child, empty keys) and the next two words' kinds. The key (`route`): five drawings (opener, pair, path, backward, beacon) and the lexical tables, read against fixed key stars. FORM (`form`): a linear map `fl` over X's condensed kind, the next word's kind, the opener's kind, the empty keys, X's type and the holder | Partly (H3, H5). The earlier probe found little gain from rVSS's view parts for the **close** decision (ROOT-CAUSE.md, 0.04 points). The keys and forms have not been probed this way, and they carry the largest excess (PLATEAU.md, "Where E1 loses to rVSS") |
| Look-ahead | in every decision: words up to p+4 at their offsets, and each kind already holds p±3, with the second level (`k2`) out to about ±6 | the word's own kind (window p±3, collapsed into 64 soft kinds); the gates also get the kinds of p+1 and p+2 (`kn1`, `kn2`); FORM gets only the next word's kind. `--look-lex` (the identities of p and p+1 in the key vote) exists but is off in k14 | Likely for types A, C, E (H5) |
| Model size and where the capacity is | 2.20 M learned numbers (9 MB), **1.97 M of them decision prototypes**: `Pr` 48 labels × 10 view parts × 4 prototypes × 1,024. No word table | 5.18 M learned numbers (`tf-dev.json`), of which the word tables `TL` + `TK` hold 1.87 M and the memory keys about 2 M. The numbers specific to each gate output are small: `gl` 3,262 weights, `fl` 1,708 (every clause form), `gs` 784, and the memory values `G*.V` 3,584 each | **Yes (H3):** rVSS spends its capacity on the read-out of each move; brainVSS on the input side. PLATEAU.md: "E1 underfits: training errors equal dev errors" |
| Loss | one cross-entropy per move, summed over all moves of the batch and divided by their number (`strategies/rvss/model/train.py` lines 428-431, with the choices of claim, point and gather added by `group_loss`). Every decision counts once | nine terms (`train.py` `losses()`: key, close, open, gather, reopen, point, pointc, form, cos). **Each term is the mean over its own records, and the nine are added with weight 1.** A batch's few REOPEN or POINTC records weigh as much as its tens of thousands of OPEN records. The cosine of the soft receivers also takes an equal share (the ALT, ALTOPEN and ALTCLOSE records are 16 M of 66.6 M) | **Possibly (H2).** ASTRA-PLATEAU.md lists this as "holds", untested. The per-batch losses swing: gather 0.002-0.17, pointc 0.000-0.34 (`v7c-k14.log`, `v7c-k15.log`) |
| Epochs and learning rate | from scratch on d20: 2 epochs at peak rate 0.02 (phase tables) / 0.005 (others), then 6 stages of 1 epoch at 0.005 / 0.002; OneCycle schedule, warm-up 5%; batch 96. **8 passes over all 777 k messages**, 2 of them at the high rate | e5-k2: 2 epochs from scratch on **v6** (239,450 messages), rate 0.01, phase 0.02. Then 7 stages of 1 epoch on v6 at 0.005, then 5 stages of 1 epoch on **v7** (k10-k14) at 0.005 / 0.002; batch 128. **Only 5 passes over the full set, all at the low rate.** In messages seen the totals are close (6.05 M against 6.2 M), but 64% of brainVSS's passes went over a set of a third the size | **Yes (H1)** |
| Dev, all moves right (teacher forcing) | `log.json`, fresh f (2,595 messages): e2 67.5%, e3 68.6%, e4 69.1%, e5 69.7%, e6 70.4%, e7 70.4%, **e8 70.5%**: flat | `tf-dev.json`, brainVSS's dev split (5,580 messages): k10 47.4%, k11 51.2%, k12 53.1%, k13 53.9%, **k14 56.0%**: **still about +2 points per epoch** | Yes (H1). The two dev sets differ. Fresh f has been the easier one for brainVSS (e1b: 48.6% on fresh f against 42.0% on dev), so the true gap is smaller than 70.5 against 56.0. rVSS's count also leaves out claim, point and gather choices |
| Dev, per decision family | fresh f: place 99.06%, close 97.48%, open 97.48%, claim 99.59%, coordination 95.17%, reopen 71.8%, point 81.8%; all 98.12% | dev: place 97.69%, close 96.27%, open 96.20%, claim 98.31%, coordination 82.23%, reopen 39.6%, point 52.1%; all 96.71% | Errors 1.3-2.5 times as many in every family; place (keys) 2.5 times |
| Legality mask | the labels each wire type has taken in the data (`allowed`); `core.legal`'s reading-time rules are **off by default** (they were measured to carry nothing) | `--valid-rules 1` (`context.py`: duplicate single-valued keys, ellipsis only to a clause with a verb) plus the domain and compatibility masks of the key | No: no circuit on 12 against 6 messages |
| Teacher forcing or own errors | teacher forcing only (the roll-in data of `rollin.py` is not in the d20 recipe) | teacher forcing only (the ALT records are soft receivers on the gold path, not the reader's own states) | No: the same on both sides. README: teacher-forced and free-running within a point for brainVSS |
| Decoding on the benchmark | beam 4 (`reading.json`), first reading | greedy, beam 1 (`decode-k14.sh`) | Little: `brainvss-k14gb` (beam) has a first-reading GOAL of 81.0% against 80.9%; rVSS README: beam 4 +0.4 exact |

## 3. Hypotheses, ranked, each with one experiment

Every experiment follows [../RUN-PROTOCOL.md](../RUN-PROTOCOL.md): one difference, the same start (`v7c-k14`), the
same records (v7), the same budget (1 epoch of v7, about 90 minutes on the GPU), seed 1, and a committed snapshot.

The natural control is **`v7c-k15`**: k14 plus one epoch with k14's flags. It is in training now. Each arm is read on:

- the teacher-forced dev table;
- a paired greedy decode on dev500, reported as messages fixed and broken;
- a greedy re-read of the official sample on the CPU (about 10 minutes with 2 processes), counted against the readings
  already known to be acceptable.

### H1. brainVSS is under-trained on the full set (strongest evidence)

**Evidence:**

- brainVSS's dev rate of all moves right rose 47.4 → 51.2 → 53.1 → 53.9 → 56.0 over k10-k14, about 2 points per
  epoch. rVSS's curve is flat by e6-e8 (70.4 → 70.4 → 70.5).
- brainVSS has seen the full set only 5 times, always at the fine-tuning rate. rVSS saw it 8 times, 2 of them at 4 times
  that rate for the phase tables.
- PLATEAU.md: brainVSS's training errors equal its dev errors. It underfits rather than overfits.
- Long messages, which need every decision right, carry the gap.

**Experiment (one difference: the peak learning rate):** k14 plus 1 epoch at `--lr-phase 0.02 --lr-scalar 0.005`,
rVSS's from-scratch rates, against k15 (0.005 / 0.002). Then let k16 decide whether the curve keeps rising.

If the higher rate gains more than k15's +1-2 points, the gap is mostly unfinished training, and the next step is
several more epochs at that rate.

### H2. The loss gives rare decisions the weight of frequent ones

**Evidence:** `losses()` averages each of the nine families over its own records and adds the averages. The families
that carry most of the official errors get one ninth of the push each, however many decisions they hold:

- keys: types A, C, E;
- open: type C;
- close: types D, F.

rVSS weighs each decision once. The rare terms swing hard from batch to batch (pointc 0.00-0.34 in the k15 log), which
adds gradient noise to shared parameters such as the kinds. PLATEAU.md section b saw head/dependent keys swing between
epochs while the total loss fell, a trade on shared parameters.

**Experiment:** a flag (off by default) that weights each term by its share of the batch's decision records, as rVSS
does, with the cosine kept at its present weight. k14 plus 1 epoch with the flag, against k15.

This needs a small change to `train.py` behind the flag, made by the one named E1 editor.

### H3. The read-out of each decision is too small

**Evidence:**

- rVSS scores each of its 48 moves against 4 learned prototypes in each of 10 parts of its view (1.97 M numbers). The
  part scores are combined by log-sum-exp, so a move can answer to several different situations.
- brainVSS's gates end in a linear map (3,262 weights for 14 outputs) and memories whose values are 3,584 numbers each.
  Every clause form comes from 1,708 weights.
- brainVSS is larger (5.18 M) but its capacity sits in word tables and memory keys.
- The errors are higher in every family, with no single weak spot. That fits a weak scorer more than missing
  information.

**Against it:**

- four times the memory slots (`e1c-gm1024-s1`) was level with its control;
- a two-layer network in the frozen probe did not beat the gate on close decisions.

Both tested more slots or a different scorer for **close** on old records, not prototypes per move on keys and forms.

**Experiment:** `--starread-lin` at full budget: the gates read the open wire's, the holder's and the last closed
wire's star bundles through a learned map per gate output, the closest existing flag to rVSS's per-part read. Run it as
k14 plus 1 epoch against k15. Its 470-step screen showed no effect (`e3-starlin`). Under the rule that short screens
are not final, it deserves this full-epoch chance.

### H4. Separate gates commit too early, and their scores are not comparable

**Evidence:**

- rVSS chooses among close-with-form, open-with-type-and-key, place-with-key, claim and point in one softmax.
- brainVSS decides close for each level first, then whether and what to open, then the key. At "is" in "is it raining"
  the key (auxiliary or verb) is fixed before anything weighs it against the alternative continuation (type A, 29
  messages). The clause form is a separate linear head (type B, 13).
- In the n-best re-decode, 54 of the 163 messages have an acceptable reading at rank 2 or 3: near misses of exactly
  this kind.

**Against it:** `e1one-k3` (`--one-softmax` beside the gate losses) read worse than its pair on records v4 (E1S.md).

**Experiment:** `--one-softmax` as k14 plus 1 epoch against k15, the full-budget second chance on the present records,
which no longer have the old train/read mismatch of the context wires.

### H5. The keys and forms see too little of the words that follow

**Evidence:** types A, C and E (88 of the 173) turn on the next one to three words. Every rVSS decision carries
p+1…p+4, each at its own offset. brainVSS's key vote sees the incoming word's own soft kind, of which 38 of 64 are in
use per word (PLATEAU.md: "the kinds are soft"); FORM sees one next kind. PLATEAU.md's frozen probe found a clear gain on
key errors from the identities of p and p+1 (−51 to −65 of 488 errors). Its short training screen `e3-looklex` moved key
errors −12 and messages +15, inside the noise of a quarter epoch.

**Experiment:** `--look-lex`, k14 plus 1 epoch against k15, read on the key errors of the dev table and on types A, C
and E of the official messages.

A second, CPU-only check of the same area is the probe planned in ROOT-CAUSE.md item 0 (`probe.py`). It puts rVSS's
kinds into brainVSS's records to test whether better kinds, rather than more context, are what the keys need. The two
readers use the same word stars (`b1/train.py` `word_stars` and `rvss/model/core.py` `Stars.f` are the same function),
so the kind tables of `vsa2k2hmm-d20-e8` can be read directly.

### Ruled out here

- **Different data.** The texts and origins are identical.
- **Origin weights.** Both are 3 / 3 / 1, and codex and pick are 1 in both.
- **Decoding.** Beam against greedy is worth 0.1-0.4 points.
- **Exposure bias.** Both readers are trained only on the gold path.
- **The legality mask.** It is stricter in brainVSS, and its no-circuit count is 12 against 6.

## Files

| File | What |
| --- | --- |
| `$SOP_NLU_LOCAL_DATA/brainvss/d20-vs-k14/extract.mjs` | levels as `run-official.mjs` computes them, for `brainvss-k14`, `rvss-d20`, spaCy and rVSS (installed) on all 1,600 messages (`all.jsonl`) |
| `$SOP_NLU_LOCAL_DATA/brainvss/d20-vs-k14/tab.py`, `groups.json` | the four groups, and the tables by type, corpus and length |
| `$SOP_NLU_LOCAL_DATA/brainvss/k14-errors/rejected-cat.json`, `nbest-check.json` | the error types of the 287 and the n-best positions (reused) |
| `$SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d20-e{2..8}/log.json`, `vsa2k2hmm-d20-e8/by-decision-d20f-fresh-f.json` | rVSS dev curves and decisions per family |
| `$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v7c-k1{0..4}/tf-dev.json`, `manifest.json` | brainVSS dev curves, flags and the chain of stages |
| `$SOP_NLU_LOCAL_DATA/rvss/model/make-distill20s.mjs`, `$SOP_NLU_LOCAL_DATA/brainvss/e1/v7/make.sh`, `prep-train.log` | how the shared set was made and prepared |
