[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Noun kind head in the pronoun rules

# A learned person sign of common nouns in the pronoun rules (2026-12-08)

**Question.** The [pronoun filters](../2026-12-08-ref-filters/README.md) found that the rules cannot tell "actress" (a
person) from "tragedy" (a thing): rules may name function words only, never nouns. The
[noun kind head](../2026-12-08-hints-human-labels/README.md#part-2-noun-kind-head-person--animal--group--thing)
(0.70 MB, person/animal/group/thing, trained on the human coreference labels of GUM, LitBank and GAP) can give that
sign. Does it make the rules choose better antecedents for "he", "she", "it"? Does the H-mix reference head add
anything on top? Kind: Reference.

**Answer in short.**

- **Replay of the 1,751 hard decisions (batches b0001-b0004): 55.6% → 57.1%** (973 → 1,000 right; 34 fixed, 7 broken;
  sign test p = 0.00003). These decisions were used to choose the variant (9 variants were tried on them), so the gain
  there is optimistic.
- **The later batches (b0005-b0014, 4,385 decisions, not used to choose): 58.9% → 59.3%** (46 fixed, 30 broken;
  p = 0.085). A small gain, not significant alone.
- **Fresh pool (seed 560944488, 300 rows, 212 pronoun decisions): 9 decisions differ, DeepSeek judged both sides:**
  right before 6, after 9 (3 only after, 0 only before; p = 0.25). 14 of 859 goals differ. Cost $0.027.
- **The head must not be read as is.** Read in its sentence, it calls almost any noun near a "he" or "she" a person
  ("politeness", "feeling", "lip", "towel"): wired that way the replay fell to 53.5% (52 fixed, 88 broken). It is
  believed only when the noun **read alone** ("the &lt;noun&gt;") is a person too. That check turns the loss into the gain.
- **The H-mix reference head hurts the rules:** alone 55.7% → 53.2% (77 fixed, 120 broken, p = 0.003); with the
  noun kind head 57.2% → 54.1% against the noun kind head alone. Not to be used.
- **Speed:** the rules took 2.1 ms a turn; with the head 132 ms a turn on the shared CPU (load about 30 on 20 cores
  during the run; one small Python process per Node process, preloaded once, one forward pass per piece, a second tiny
  pass only for the words it reads as persons).
- **Proposal:** switch it on by default (the gain holds in direction on all three sets, nothing measured goes the other
  way). Left off in the code until the semantic-train loops that import the rules are at a batch boundary.

## Terms used here

| Term | Meaning |
| --- | --- |
| Noun kind head | `strategies/syntactic-segmenter/nounkind.py`: one layer on the frozen syntacticSegmenter trunk (`brainvss/model/combvss-current`), per word p(person), p(animal), p(group), p(thing). Model `local-data/soplang-nlu/syntactic-segmenter/nounkind/n1/nounkind.pt` |
| Common noun | A thing with a concept and no name. Names stay with the rules' own signs (a name is person-like there) |
| Read alone | The same head on the two words "the &lt;noun&gt;", with no sentence around |
| Replay | `experiments/decision-ranker/extract.mjs` reads the asking batches again with the current rules and matches every pronoun decision to Qwen's agreed answer (two orders, the same answer). Right: the chosen candidate's head is the answer's head, or the answer is outside/none and the rules chose nothing |
| A, B | A: the 1,751 decisions of b0001-b0004 (1,750 matched now). B: the 4,385 of b0005-b0014 |
| Fixed, broken | Decisions right only after, right only before |
| Sign test | Two-sided exact binomial test on fixed against broken |

## What the rules do with it (`strategies/goal-rules/nounkind.mjs`, `references.mjs`)

Switch: `SOP_GOAL_NOUNKIND=on` (unset: the rules as before; the off replay gives the same 973 of 1,750 as the
pronoun-filter page). Fixed thresholds, not fitted: person when p(person) ≥ 0.7 **and** the noun read alone has
p(person) ≥ 0.5; a thing when p(person) ≤ 0.3; otherwise the head says nothing.

| Use | Pronoun | What changes | Example (replay A, fixed) |
| --- | --- | --- | --- |
| add | he, she (and forms) | A common noun the head calls a person gets the person sign: +30, and it is no longer "no sign of a person, not a doer" (weak) | "every man should stand with his hat off" (his: man, before: citizen) |
| drop | he, she | A common noun the head calls a thing loses the weak sign "a thing of the speaker" ("my anniversary") | "he continues to imitate me … I already told him" (him: colleague, before: fun) |
| it | it, its | A common noun the head calls a person weighs 30 less | "Edison discovered direct current electricity … his company showed how powerful it was" (it: electricity, before: company) |

Every candidate with a sign carries the reason ("noun kind: a person", "noun kind: a thing", "noun kind: a person,
for it"), and `decide()` logs the signs of the candidates (`signs`).

How it runs: `lib/goal-session.mjs` asks the head for every piece of a session when the switch is on (no import
otherwise); the Python process (`nounkind.py serve`) is started once per Node process, on the CPU, 2 threads, and kept;
a piece is read once (cache by its words). The mention keeps the index of its head word (`headAt`, `clauses.mjs`).

## Results

### Replay A (1,750 decisions; the variant was chosen here)

| Variant | Right | Fixed / broken | p |
| --- | --- | --- | --- |
| Off (the rules now) | 973 (55.6%) | | |
| add + drop + it, head read in its sentence | 937 (53.5%) | 52 / 88 | 0.003 |
| add only, in its sentence | 937 (53.5%) | 40 / 76 | 0.001 |
| drop only | 979 (55.9%) | 7 / 1 | 0.07 |
| it only | 973 (55.6%) | 13 / 13 | 1 |
| add + drop + it, he/she/it of the sentence read as "they" (masked) | 953 (54.5%) | 46 / 66 | 0.07 |
| add + drop, masked, only words of the trunk's vocabulary | 959 (54.8%) | 33 / 47 | 0.15 |
| add + drop, masked, p(person) ≥ 0.95 | 956 (54.6%) | 31 / 48 | 0.07 |
| add + drop + it, masked, read alone too | 995 (56.9%) | 33 / 11 | 0.001 |
| **add + drop + it, read alone too, common nouns only (kept)** | **1,000 (57.1%)** | **34 / 7** | **0.00003** |
| H-mix reference head alone (with, ref part), 1,743 paired | 927 of 1,743 (53.2%, off 55.7%) | 77 / 120 | 0.003 |
| Kept + H-mix reference head, against kept | 943 of 1,743 (54.1%, kept 57.2%) | 80 / 134 | 0.0003 |

With the check "read alone", masking the pronouns changes nothing (two runs, the same 992); the kept variant does not
mask. "Common nouns only" left out "everyone": read alone it is a person, and "his" took it instead of the name said
before ("eliminate Sporticus 10's influence. We know we can't beat his tactics").

### Replay B (4,385 decisions, not used to choose)

| Run | Right | Fixed / broken | p |
| --- | --- | --- | --- |
| Off | 2,584 (58.9%) | | |
| Kept | 2,600 (59.3%) | 46 / 30 | 0.085 |

### Fresh pool (seed 560944488; the h5 page's draw)

The draw (`draw.jsonl`, `build.json` of the h5 off run) read again by the rules off and on, the same cached brainVSS
syntax (model v24-ka-c24-slim). Only the pronoun decisions that differ were judged: DeepSeek (deepseek-v4-1-flash-1017,
thinking low, through Vibe, stdin closed), the RIGHT probe of `local-wire-judge.mjs refs`, each side alone, cap $2.
Verdicts in a store of their own (`SEMANTIC_GOAL_JUDGED=local-data/soplang-nlu/semantic-goal/nounkind-rules/judged`),
not the dataset's. No Qwen. No `report`.

| | Count |
| --- | --- |
| Pronoun decisions in both runs | 212 |
| Differing | 9 (in 4 rows; 14 of 859 goals differ) |
| Right before / after | 6 / 9 |
| Only before / only after | 0 / 3 (p = 0.25) |
| Cost | 21 calls, $0.027 |

The 3 won: "can't you just spare 1 hour for him" (him: god, before: mom); "turn him into her idea" (him: man, before:
story); "where ray of white and red light flow on his chest" (his: jesus, before: ray). The 6 others moved from an
earlier "she" to "girl" in the same chain: right both ways.

## Examples read (replay)

Fixed (A):

- "It's about a woman who's husband died, only he wasn't really dead." he: husband (before: outside).
- "If you refuse it will be a lifelong sorrow on a poor little orphan girl, would you, even if she had a dreadful
  temper?" she: girl (before: Mrs Lynde).
- "Her husband was a British officer, and she is very careful what sort of boarders she takes." she: lady (before:
  Miss Barry; the lady is in the sentence before).
- B: "One lady sent her new sewing machine to the fund." her: lady (before: Jumbo Retention Fund).
- B: "The story is about a man that discovered he has the power to change his size at will." his: man (before: story).

Broken (A and B):

- "I spoke briefly to my doctor about it and he said it's getting safer every day": he: outside (before: doctor). The
  head called "doctor" a thing here, so the weak sign of "my doctor" was dropped (use "drop").
- "But a very young girl should not ask for an invitation for a man—or anyone—since it is more fitting that her mother
  ask for her": her: man (before: girl). Both are persons now; the nearer one weighs more.
- "Maria had been enjoying his attention and he was more than willing to sing his praise and love for her despite
  knowing full well she was in a relationship": she: love (before: Maria). The head still called "love" a person,
  also read alone.
- B: "I know a little boy called Shane He has an amazing, unique brain": he: boy (before: Shane). Right in meaning,
  wrong by the measure (the answer is the name).
- B: "I like to eat with my puppy, and she's not allowed to have a pickle": she: pickle (before: puppy).

Most remaining errors are the head's false persons (love, pickle, smile, notch) and the nearer of two persons.

## Limits

- The head reads the context more than the word: its trunk is a syntax model, and a frozen one; its lexical sense is
  weak (out-of-vocabulary words are read from letters and context). The "read alone" check is a patch on that; a head
  trained to read the noun phrase alone, or a trunk with word meaning, is the next step if the sign should get better.
- The variant was chosen on A; B and the fresh pool are the fair checks, and both are small gains.
- The fresh pool has few pronoun decisions this changes (9 of 212).
- Speed: about 130 ms a turn on the loaded CPU, against 2 ms for the rules alone. Batching the pieces of a text in one
  call would cut it.

## Decision proposal

Switch it on by default: `nounKindOn` in `strategies/goal-rules/nounkind.mjs` (`SOP_GOAL_NOUNKIND !== 'off'` instead of
`=== 'on'`). Not done here: the semantic-train loops import the rules, so the coordinator flips it at a batch
boundary. Do not use the H-mix reference head in the rules.

## How to repeat

| Step | Command (from `soplang-nlu/`) |
| --- | --- |
| Replay | `cd experiments/decision-ranker && SOP_GOAL_NOUNKIND=on node --import ./hook.mjs extract.mjs $SOP_NLU_LOCAL_DATA/semantic-goal/nounkind-rules/final2.jsonl b0001 b0002 b0003 b0004` (off: without the variable, `off.jsonl`; B: batches b0005 … b0014) |
| Variants | `SOP_GOAL_NOUNKIND_PARTS=add,drop,it`, `SOP_GOAL_NOUNKIND_ALONE=0`, `SOP_GOAL_NOUNKIND_MASK=they`, `SOP_GOAL_NOUNKIND_KNOWN=1`, `SOP_GOAL_NOUNKIND_MIN=0.95`; H-mix refs: `SOP_GOAL_NOUNKIND_HINTS=<hints.pt> SOP_GOAL_HINTS=with SOP_GOAL_HINT_PARTS=ref` |
| Score | `node experiments/ref-filters/score.mjs <off.jsonl> <on.jsonl> --batches b0001,b0002,b0003,b0004 --examples 10` |
| Fresh pool | copy `draw.jsonl`, `build.json` of `$SOP_NLU_RUNS/2026-12-08-hints5-off-semantic-goal-official-fresh-s560944488` into two folders; `run-official.mjs read --run <dir>` without and with `SOP_GOAL_NOUNKIND=on`; `SEMANTIC_GOAL_JUDGED=<own store> node experiments/nounkind-rules/ref-judge.mjs <off>/baseline.jsonl <on>/baseline.jsonl <on>/refs-deepseek.json --max-usd 2 < /dev/null` |
| Head on the gold antecedents | `python strategies/syntactic-segmenter/nounkind.py decisions --trunk <combvss-current> --head <nounkind.pt> --data <ref-filters before.jsonl> --batches b0001,b0002,b0003,b0004 [--mask they\|alone]` |

Data: `$SOP_NLU_LOCAL_DATA/semantic-goal/nounkind-rules/` (replays, logs). Run folders:
`$SOP_NLU_RUNS/2026-12-08-nounkind-{off,on}-semantic-goal-official-fresh-s560944488` (the on folder also holds the
read before the "common nouns only" fix, `baseline-before-concept-fix.jsonl`).

On the gold antecedents alone (the measure of the head page): with the pronouns of the sentence read as "they", the
head is right on 78.2% of the gold common nouns, not 84.4%; part of the 84.4% came from the pronoun being decided.
Read alone: 76.9% of the gold common nouns; over all 453 gold nouns and names, 95.5% of the things and only 39.7% of
the persons (read alone it rarely says person, so as a check it removes false persons and keeps few).

---

Up: [Semantic-goal layer](../../semantic-goal/README.md) · Previous: [Hint heads from human labels](../2026-12-08-hints-human-labels/README.md)
