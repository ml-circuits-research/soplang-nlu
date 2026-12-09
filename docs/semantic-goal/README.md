[Home](../README.md) › Semantic-goal layer

# The semantic-goal layer

This page: the layer above syntax: what we want from it (its purpose, the wire, the kinds of wire), how far the tools and rules are, and the decisions taken. The details are on four pages listed below. Kind: Explanation.

**What this page is.** It states the target: what the layer must write. The tools (schema, checker, session) and the rules (`strategies/goal-rules/`) are improved step by step towards it; how far each part is, is in [State of the implementation](#state-of-the-implementation).

## Purpose

The [syntax layer](../schema/overview.md) reads each sentence by itself. It keeps every word and decides no reference.

The semantic-goal layer starts from that reading and writes **what was understood**, in a standard form:

1. The grammar of the language is removed. Articles, pronouns, auxiliaries, question words and word endings do not appear as values.
2. Each reference is decided. The word "she" disappears; in its place stands the wire or the word of the person meant.
3. The content words stay: verbs, nouns, describing words and names, in their base form. A later stage resolves them against memory and knowledge. This layer does not have to resolve everything.
4. Each thing the user stated or asked becomes a separate circuit that a later stage can handle alone.

The layer does not see what earlier requests produced. It works from the texts of the session.

## A wire

A wire is one action, one state or one described thing. It has a content word and roles. A wire must be complete (owner, 2026-12-07): a content word, a name, a text, alternatives, a topic or a whole, and the doer and object its verb needs; a role taken from the context, not said, is named in `inferred` ([Complete wires](form.md#complete-wires), [Said or inferred](form.md#said-or-inferred)). Before 2026-12-07 a wire could lack the content word when only a role or a quantity was known ("how much" was `@t1 semantic-goal.task quantity=asked`); the checker now reports such a wire as a fragment.

```sop
@g1 semantic-goal.info concept="live" tense=present agent=$q1 location="Rome"
@q1 semantic-goal.query concept="sister" name="Anna" possessor=user
```

This is "My sister Anna lives in Rome." The first wire is the state of living. The second is the person. An action and a thing have the same form: `concept` plus roles.

## The kinds

The type of a wire says what a later stage must do with it. The layer must be general (any chat, manual or novel), so
the types follow standard theory: speech acts (Searle: assertives, directives, commissives, expressives, declarations),
the dialogue acts of ISO 24617-2, the belief–desire–intention model (BDI) of agents, and hard against soft constraints
from constraint satisfaction. A type stays even if today's data rarely shows it.

| Type | What a later stage does |
| --- | --- |
| `semantic-goal.info` | Keeps it in mind: a fact about the world, a new thing brought in, an event told in a story. |
| `semantic-goal.profile` | Keeps it for the whole session: a fact about the speaker ("I'm vegetarian", "my boss is Ana"). |
| `semantic-goal.preference` | Uses it to rank: a soft constraint, broken if nothing else fits ("I prefer window seats", "I'd rather", "I hate long emails"). |
| `semantic-goal.constraint` | Applies it: a hard constraint that stays in force for the requests that follow, until replaced ("only", "must", "don't"). |
| `semantic-goal.desire` | Notes what the speaker wants or needs ("I want to learn Spanish"). |
| `semantic-goal.intention` | Notes the speaker's plan ("I'm going to Paris next week", "I plan to"). |
| `semantic-goal.opinion` | Notes a judgement ("I think it's too formal", "this is great"); about an earlier answer it usually becomes a constraint for a revision. |
| `semantic-goal.query` | Finds it: a question, or a thing that should already exist and must be looked up. |
| `semantic-goal.task` | Does it or produces it: a request that needs work, or a thing that must be made. |
| `semantic-goal.suggestion` | Weighs it: a soft directive, not an order ("maybe try", "you could", "how about"). |
| `semantic-goal.commitment` | Notes a promise or an offer by the speaker ("I'll send you the file", "let me check"). |
| `semantic-goal.declaration` | Carries it out by being said: a performative ("I cancel the order", "I accept the terms"). |
| `semantic-goal.answer` | Fills an open question of an earlier turn ("yes", "the blue one", "Tuesday"). |
| `semantic-goal.correction` | Replaces an earlier value, the speaker's own or the partner's ("no, I meant Tuesday", "actually make it 3"). |
| `semantic-goal.agreement` | Accepts an earlier proposal, offer or claim ("sounds good", "ok, do it"). |
| `semantic-goal.disagreement` | Rejects one ("no, that's wrong", "not that one"). |
| `semantic-goal.acknowledgement` | Notes that the speaker heard or understood ("ok", "got it", "I see"), with nothing accepted. |
| `semantic-goal.topic` | Opens, closes or switches a topic ("by the way", "anyway", "back to the flights"). |
| `semantic-goal.expressive` | Notes it: a greeting, thanks, apology, goodbye or reaction, tied to what is discussed. |
| `semantic-goal.attachment` | Works on it: text or data handed over. Its text is kept whole and is not read. |

**Query or task.** A query asks for information that is expected to exist: in the session, in the user's data, or in general knowledge. A task asks for something to be done, made or worked out. The border is flexible; a query may later turn out to be a task.

**Keys, not types,** for what does not change the handling: who said it in reported speech (`speaker`: "she said
that ..." gives `speaker=$q1`), a supposed or conditional world (`mood=hypothetical` for "suppose", "imagine"), and the
speaker's nuances (`focus`, `certainty`, `emphasis`, `attitude`).

**Indirect requests** (a request said as a statement of desire: "I want you to write a poem", "I need a summary",
"could you"): the request is the goal, and the desire is its own wire, linked by `given`; no word is lost. The agent of
the wanted thing tells a desire from a request: "I want to learn Spanish" (agent `user`) is a desire only.

```sop
@g1 semantic-goal.task concept="write" agent=assistant theme=$t1 given=$w1
@t1 semantic-goal.info concept="poem"
@w1 semantic-goal.desire concept="want" agent=user theme=$g1
```

**Why the types help with context.** `answer`, `correction`, `agreement`, `disagreement`, `acknowledgement` and an
`opinion` on an earlier reply point backwards by their nature: once the type is found from linking words and common
verbs ("no", "actually", "I meant", "sounds good", "too"), the rules know to look for the earlier turn they complete.
`profile`, `preference` and `constraint` are what the session carries forward.

## The pages

1. [Values, roles and what grammar becomes](form.md): values, the table from grammar to circuit, the roles and other keys, new and known things, questions. *Reference.*
2. [Goals, examples, attachments and the session](goals.md): links between goals, what one goal circuit holds, more examples, attachments, the session API, the dataset format. *Reference.*
3. [Checks and planned strategies](checks.md): what a program can check without a language model, and how goal circuits will be written. *Explanation.*
4. [Research this follows, and what the layer leaves open](research.md). *Explanation.*
5. [Training rows by asking](train-ask.md): the goal rules write, the local Qwen answers a few short questions where they left something open. *How-to.*
6. [How goals are counted: three levels](measures.md): flexible, normal and perfect, and which application needs which. *Explanation.*
7. [Status and next steps (resume here)](status-and-next.md): numbers, running work, ordered next steps, decisions in force. *Reference.*
8. [Experiments log](experiments.md): every experiment, how it was measured, the result, the decision and the weak points of its method. *Reference.*

The schema file of this layer is `schemas/semantic-goal/schema.sop`; every schema of the project, with one line per wire type: [The schemas](../reference/schemas.md). The same sentences in both layers: [Syntax and semantic goals](../concepts/syntax-and-semantics.md).

## State of the implementation

| Part | State |
| --- | --- |
| Wire types | The schema, the checker and the rules know all 20 types of [The kinds](#the-kinds), `mood=hypothetical` and `speaker`. The rules find the 14 new types by cue words, common verbs and position (`acts.mjs`). Real labelled rows for `declaration`, `answer` and `topic` were mined from oasst2 sessions in step 3 (see below). |
| Schema, this page, 26 seed rows (41 circuits) | Follow this page. The labels of the seed, benchmark 1 and the training rows were converted to the 20 types: 484 changes proposed by rule, 360 accepted by the local judge (column `typed`; the others keep their type, with a note in `typed_note`). |
| Checker `lib/semantic-goal.mjs`, session `lib/goal-session.mjs`, tests | The checker accepts all 26 seed rows. The session has an entity registry (`session.entities()`: one id per thing across turns, number, person or group, gender, where it was said) and session rules (answer, correction, agreement, continuation, what is carried forward); invented sessions test each (`tests/goal-session-rules.test.mjs`). |
| Rules baseline `strategies/goal-rules/`, with its word and decision tables in `lexicon/en.goal/` | Three passes (each clause, references, types and links). It writes 25 of the 41 seed circuits exactly (seed read with its converted types). About 2 ms per turn, without the syntax reading. [Measurements](../../tests/benchmark/semantic-goal/README.md). |
| Trained scorer for the choices the rules cannot make (role of a linking word, what a pronoun means, which statements bear on a request) | Not started. The rules log every such choice with its candidates. |
| Segmenter hints (2026-12-07) | syntacticSegmenter gives three hint heads (act type, reference, person or group) in the same pass as brainVSS's channel; brainVSS readings unchanged (parity 311/311 and 100/100). Held out they learn (act 79%, reference 74%), but on benchmark 1 they do not help the rules yet: wires plausible 86.5% alone, 84.8% with hints, 80.6% hints alone; pronouns 58%, 55%, 33%. Off by default (`SOP_GOAL_HINTS`); more data asked of the data session. [Results](../results/2026-12-07-segmenter-hints/README.md). |
| Segmenter hints h4 (2026-12-08) | Retrained on the night's data (11,458 training pieces against 4,979; rows corrected or written by Qwen and generated dialogues; label builder fixed for inferred values, "be", and rows with an empty `refs` list). Better on its own held-out pieces than h3 (act 75.2% against 73.6%, rarer types 47.0% against 39.0%, reference 70.6% against 69.3%), but on 356 official rows (seeds 899961526 and 263853893, local Qwen) the rules alone still win: wires plausible 80.7% alone, 79.9% with h3, 80.0% with h4; goals accepted 57.3%, 56.6%, 56.6%; pronouns 55.0%, 52.3%, 54.3%. Hints stay off. [Results](../results/2026-12-08-segmenter-hints-h4/README.md). |
| Segmenter hints h5 (2026-12-08) | Rules fixed after the h4 diagnosis (act hint only to constraint/commitment by the table `en.goal.hint`, never the only request; "outside" keeps agreeing same-sentence candidates; no +15 for "group"), 33 "outside" labels relabelled, heads retrained (rarer act types 53.9% against 45.9% held out). On the fresh pool (seed 560944488, 300 rows, every variant judged by Qwen, no label route) the rules alone are still best: wires 73.3% / 72.9% h4 / 72.1% h5, goals 45.4% / 44.7% / 44.4%, pronouns 35.8% / 32.5% / 33.5%. Old seeds favour h5 but more than half their pieces are in h5's training data (released texts). Hints stay off; a DeepSeek judging was not run (no spending allowed). [Results](../results/2026-12-08-segmenter-hints-h5/README.md). |
| Segmenter hints on clean data (2026-12-08) | Heads retrained only on the goals the DeepSeek filter keeps (act labels −44%): held-out accuracy unchanged (act 78.2%, ref 73.1%); rules with hints against rules alone on 300 fresh turns, judged by SWE-2: 14 against 11 differing goals (p = 0.69) with 2 own layers, 4 against 14 (p = 0.03) with 1. Hints stay off. [Results](../results/2026-12-08-segmenter-heads-clean/README.md). |
| Pronoun filters as demotions (2026-12-08) | Every pronoun filter now logs its reason in `decide()`; "he"/"she" no longer drop a doer with no person sign (it weighs 30 less), "they" may take a singular doer (a kind or a group), gender from an earlier binding demotes, apposition binds ("Abraham Lincoln, he"), "my 100 year old grandma" is one person, "gentlemen" is plural. Replay of the 1,751 Qwen-agreed hard decisions: 54.4% → 55.6% (23 fixed, 3 broken); later batches 58.4% → 58.9%. Fresh pool unchanged (goals 45.4% → 45.3%, pronouns 35.8% both; 19 goals differ). No learned person sign of nouns exists yet: the next step. [Results](../results/2026-12-08-ref-filters/README.md). |
| Noun kind head in the pronoun rules (2026-12-08) | A learned person sign of common nouns (`SOP_GOAL_NOUNKIND=on`, off by default for now): believed only when the noun read alone is a person too. Replay of the hard decisions 55.6% → 57.1% (34 fixed, 7 broken), later batches 58.9% → 59.3%, fresh pool 3 more pronouns right of 9 that differ (DeepSeek). The H-mix reference head hurts the rules. [Results](../results/2026-12-08-nounkind-in-rules/README.md). |
| Oracle hints ceiling (2026-12-07) | Perfect hints computed from benchmark 1's labels in place of the segmenter's (evaluation only): wires plausible 86.5% → at most 87.8%, pronouns 58% → 57%, though the type agreement with the labels rises 83% → 91%. The bottleneck is the rules, not the segmenter: most wrong types are goals that should not exist (31 of 44) or inner wires the act hint never reaches (67 of 111); pronouns fail where the right word is no candidate (13) or the antecedent is in another sentence (19). Syntax: a perfect role channel fixes 37 of 144 brainVSS long-piece failures; 89 read the same. [Results](../results/2026-12-07-oracle-hints/README.md). |
| Benchmark with written and judged circuits | Benchmark 1: 100 held-out real rows (40 long, 30 medium, 30 with context), 479 goal circuits written by Claude Opus; the judge (Codex) accepts 376 (78.5%) and finds 59 rows complete. The rules baseline with spaCy syntax: 14 circuits equal, overlap F1 0.289 (Smatch-style), the judge accepts 59 of its 580 goals; brainVSS syntax: 13, 0.267, 49 of 589. [Results and open questions](../results/2026-12-04-semantic-goal-1/README.md). |
| Where the rules lose (step 1, 2026-12-07) | Local Qwen judge, wire by wire, on benchmark 1: 80% of the rules' wires plausible with spaCy, combVSS or gold syntax alike, so the loss is in the rules; references right 45% (pronouns 38%, across turns 2 of 10, outside the text 2 of 16); top causes: pasted material read as statements, references, reactions to the unseen reply. [Results and proposed fixes](../results/2026-12-07-semantic-goal-step1/README.md). |
| Rule fixes (step 2, 2026-12-07) | Six fixes, measured one by one on benchmark 1 (same judge as step 1): wrong wires 394 → 174 (plausible 79.8% → 86.8%), references right 45% → 56% (pronouns 38% → 51%); outside the text still 3 of 14. Pasted material stays one attachment (the biggest gain). One part of fix 6 was negative and dropped. The 14 new types are neutral to slightly negative (85.0% against 86.0%); the rules agree with the converted label types on 72% of paired goals. [Results](../results/2026-12-07-semantic-goal-step2/README.md). |
| Context and references (step 3, 2026-12-07) | The entity registry and five fixes, measured one by one on benchmark 1 (twenty-type judge): references right 70 → 78 of 126 (pronouns 51% → 60%; outside the text 3 → 5 of 15; earlier turn 4 → 5 of 9); wires plausible 85.2% → 85.5%; goal types agree with the labels on 72% → 82% of paired goals (format rules written as commands are now constraints); about 1.7 ms per turn, as before. [Results](../results/2026-12-07-semantic-goal-step3/README.md). |
| Rule fixes on the official benchmark (2026-12-07) | Fifteen fixes, each covered by a unit test (`tests/goal-rule-fixes.test.mjs`, `tests/goal-rule-fixes-r2.test.mjs`). Fixes 1-6, measured one by one on the first draw (seed 544599748): wires plausible 86.7% → 88.9%, goals accepted 71.1% → 74.3%, all six positive or neutral. Round 2 (nine fixes, developed on 920 training-side rows judged by the local Qwen, `tests/benchmark/semantic-goal/dev-ab.mjs`): only the delivered thing of a task is `task`; binding principle B (a pronoun never means a thing of its own clause, nor the head of its own relative clause); a time is no antecedent; "they" takes two persons up to two sentences back; "pls" and "plz" are silent; "like" is a wish only with "would"; a chain of the same pronoun stays on one thing; a year or a date after "in" or "on" is a time. On the same rows of seed 6925906: wires plausible 85.3% → 86.0%, goals accepted 69.5% → 69.8%, pronouns 64.2% → 61.0% (the pronoun chain carried one earlier error to later pronouns in two rows). [Results](../results/2026-12-07-round2-semantic-goal-official-s6925906/README.md). |
| Rule fixes, round 3 (2026-12-07) | Eight fixes (`tests/goal-rule-fixes-r3.test.mjs`), developed on training-side rows only with `dev-ab.mjs` (local Qwen judge): a person pronoun bound to a thing for want of a person is a weak binding that starts no pronoun chain and teaches the registry nothing; a chain of "it" from an earlier sentence does not override a fitting thing of the pronoun's own sentence; a name keeps one thing when its number counts another word ("Two-year-old Carisha"); a thing taken up by "it" is not taken by "he"/"she"; with no person, "he"/"she" take only a doer (subject, agent, a thing a clause describes), else outside the text; a reaction after a reply the session holds is about the reply as a whole; a clock time or a decade is a time; degree words give `degree` (settled case 22). Dev A/B, all fixes: 920 short rows wrong wires 50 → 45, rejected goals 26 → 23; 395 pronoun-rich rows rejected goals 36 → 29, references right 39 → 71 of 103; 127 rows with context wrong wires 159 → 119. On the official draws the fixes change few rows: seed 328991736 read again changes 3 rows (wires plausible 88.6% → 88.5%, goals accepted 75.0% → 74.9%, references the same); fresh seed 2564769330: 88.4%, 74.8%, references 64.4%, pronouns 59.5%. |
| Complete wires (owner, 2026-12-07) | Defined in the schema (core keys `content`, `head`, `argument`; needs from `lexicon/en.valency`; [Complete wires](form.md#complete-wires)) and checked by `checkComplete`; values taken from the context are named in `inferred` ([Said or inferred](form.md#said-or-inferred)). Before: about 7-8% of the wires of the official runs and of the dataset's accepted goals were incomplete (missing doers most, then fragments, verbs dropped with "be", missing objects, pronouns left as words), and the old judge accepted incomplete goals as often as complete ones. Goal rules `fill.mjs` (steps 1, 3, 4; dev A/B on training rows with the new judge: 395 pronoun-rich rows wrong wires 118 → 93 and 189 → 172, rejected goals 58 → 46 and 107 → 90; steps 5 and 6 measured and left off). On seed 328991736's rows, new judge, Qwen only: incomplete wires 6.7% → 5.3%, wires plausible 82.6% → 82.8%, goals accepted 65.1% → 65.7%. Not done: the implicit-argument head of syntacticSegmenter (no labels yet: the training rows do not carry `inferred`). |
| Unresolved things (owner, 2026-12-07 night) | What the text does not identify is a query wire with the criteria the text gives, never the pronoun word ([Unresolved things](form.md#unresolved-things)): number (`quantity`), new keys `animacy` and `gender` from the pronoun, the noun and what is said of it. The unseen reply is `concept="reply" possessor=assistant inferred=concept inferred=possessor`; "be" with only a place or a time is `concept="be"`; "how much" with no noun asks `concept="amount"` (dimension open; the rules do not infer it from the context yet). `checkComplete` accepts a query with criteria; the judge rules have UNRESOLVED THINGS (`judge-rules ce7ef15a1c83`). Dev A/B on training rows (new judge, Qwen): 60 pronoun-rich rows wrong wires 303 → 251, rejected goals 174 → 134 (better 39, worse 6); 36 rows with context 158 → 131, 70 → 57; 80 short rows 181 → 102, 105 → 72. Eval labels converted: 190 circuits (153 certain, 37 of 78 uncertain rejected by Qwen and left out of `accepted_goals`, column `unresolved`). Official, same rows of seed 899961526 under the new judge: round-4 rules 79.3% / 54.7%, new rules 81.0% / 58.8%, incomplete wires 6.1% → 3.2%; fresh seed 263853893: 80.6% / 56.2%, references 56.6%. Open: "everything", "something", "nothing" with no noun are still fragments (`quantity=all` alone). |
| Corpus annotations (2026-12-08) | The human labels of 16 public corpora (dialogue acts, intents, slots, dialogue-state references, coreference) in `webmeet-dataset/corpus-annotations/`, mapped by data tables to our goal types, roles and references: 1,070,647 training rows (673,788 with a goal type, 1.06 million role spans, 107,981 with references; 29,770 reference entries name their word), 43,527 held-out rows of official test splits. Not used for training yet; for the act, role and reference hint heads. See its README. |
| Judged circuits | Every goal circuit and reference decision the judge read is in `webmeet-dataset/semantic-goal/verdicts/` (accepted or rejected, with grade, reason, judge, rules and date); none is kept in soplang-nlu. |
| Real sessions without labels | 2,996 rows in `webmeet-dataset/semantic-goal/train*`, 291 of them held out. |
| Official semantic-goal benchmark (2026-12-07) | Run seven times on four random draws (178 of 1,780 held-out rows each, brainVSS syntax, rules about 1-1.5 ms per turn). Latest fresh draw (seed 2564769330, rule fixes up to round 3): wires plausible 88.4%, goals accepted 74.8%, references right 64.4% (pronouns 59.5%), goal types 100% of 16 paired goals on the 7 benchmark-1 rows drawn. Each run saves its accepted circuits in the dataset (about 1,500 so far), so later runs need fewer LLM calls. Top losses: wrong role keys, parts of the input left out, wrong wire types, wrong references, and one request split into several goals. See [Official semantic-goal benchmark](#official-semantic-goal-benchmark). |
| Official benchmark under the new judge (2026-12-07 evening) | From 2026-12-07 evening the judge has the rule of complete wires (judge rules `judge-rules 42a873d10aca`: a fragment, a missing doer or object that the context fills, a pronoun left as a word when the text names the thing are not plausible) and the local Qwen judge alone decides (no DeepSeek, `--max-usd 0`). **Scores before and after are not comparable**: the round-3 rules on seed 328991736 fall from 88.5% / 74.9% (old judge with DeepSeek) to 82.6% / 65.1% (new judge, Qwen only). Fresh seed 899961526 with the rules of round 4: wires plausible 77.9%, goals accepted 51.1%, references right 60.4% (pronouns 56.3%), incomplete wires 6.4% (no-verb 66, missing doer 57). |

## Official semantic-goal benchmark

**Target (owner decision of 2026-12-07).** The evaluation is built by judging our own outputs, not by labels written in
advance. Each run draws a fresh random 10% of a fixed pool of held-out real texts, reads them, has every goal circuit
judged for plausibility, and saves the accepted circuits in the dataset. The next run matches those exactly, with no
LLM. After a few rounds of run, judge and dataset update, the evaluation is correct and cheap. It mirrors the syntax
[official benchmark v4](../validation/official-benchmark.md).

| Part | What it is |
| --- | --- |
| Pool | Since 2026-12-08 (`--pool fresh`, the default): `webmeet-dataset/semantic-goal/eval/fresh/`, 3,000 real user turns that never reached any of our data (WildChat-4.8M conversations of 2025, Arena 140k user prompts, HH-RLHF test files), with the earlier user turns of their conversation as context: context 700, long 602, short 1,698 (see [Fresh evaluation pool](#fresh-evaluation-pool)). Left out at every run: texts with credentials or contact details, and any input also on the training side. The old pool (`--pool old`, runs before 2026-12-08): the rows of `semantic-goal/eval/<source>/` and the real turns of the syntax official benchmark (`syntax/eval/real-turns/sample.jsonl`, ARC left out for its licence); 1,780 rows on 2026-12-07, most of which had reached training indirectly. |
| Draw | `SOP_SG_SHARE` (default 0.1) of the pool, ordered by the SHA-256 of seed and text; a new random seed each run. |
| Reading | brainVSS syntax (the default reader, its own installed model; readings cached per model and reused), then the rules `goal-rules` with the session, hints off. |
| Judging | Each distinct goal circuit of a row: `label` (equals a label of its row: no LLM), `reuse` (a verdict of an earlier run under the same judge rules: no LLM), `qwen` (the local Qwen judge, wire by wire, through pworker at normal priority; its acceptance is final), `deepseek` (a goal Qwen did not accept goes once to DeepSeek through Vibe, cap `--max-usd` 5; since 2026-12-07 evening `--max-usd 0`: Qwen only, owner). A label that is not complete (`checkComplete`) is judged, not taken as accepted. The judge's rules include complete wires since 2026-12-07 evening (`judge-rules.mjs` COMPLETENESS). Reference decisions (pronouns, "the X", "one", fragments) are probed by the local Qwen judge. Every verdict goes to `webmeet-dataset/semantic-goal/verdicts/` (run <run>). |
| Publish | Every accepted goal circuit that is no label of its row yet goes to the column `accepted_goals` (a JSON list of circuits) of its row in `semantic-goal/eval/fresh/<source>/` (old pool: `semantic-goal/eval/<source>/`, where a real turn with no row yet got a new row with origin `official-eval`). All are evaluation rows, never training rows. |
| Scores | Wires plausible (the share of the goals' own wires the judge finds plausible), goals accepted, goal type accuracy on the rows with written labels, references and pronouns right, ms per turn, the route counts, by kind of row (short, long: 100 words or more, with context), and the top causes of rejected wires as the work list for rule fixes. |

```sh
node tests/benchmark/semantic-goal/run-official.mjs all     # fresh pool, new random seed: prepare, read, judge, score, publish, report
node tests/benchmark/semantic-goal/run-official.mjs all --max-usd 0                 # the same, local Qwen judge only
node tests/benchmark/semantic-goal/run-official.mjs score --run $SOP_NLU_RUNS/<date>-semantic-goal-official-fresh-s<seed>
node tests/benchmark/semantic-goal/run-official.mjs all --pool old                  # the old pool, for comparisons with earlier runs
(cd ../webmeet-dataset && git add semantic-goal semantic-goal/verdicts && git commit)
```

State, run by run (routes: `label` = equals a label of the row, `reuse` = a verdict of an earlier run, `qwen` = judged now by the local Qwen judge, `deepseek` = a goal Qwen did not accept, judged once by DeepSeek):

| Run | Rows | Wires plausible | Goals accepted | References right | Routes (label / reuse / qwen / deepseek) | DeepSeek cost |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| [2026-12-07, seed 544599748](../results/2026-12-07-semantic-goal-official-s544599748/README.md) | 178 | 86.7% | 71.1% | 59.0% | 2 / 29 / 299 / 181 (36 accepted by DeepSeek); 4 not valid circuits | $0.68 |
| [2026-12-07, seed 544599748, fixes 1-6](../results/2026-12-07-fixes1to6-semantic-goal-official-s544599748/README.md) | 178 | 88.9% | 74.3% | 59.5% | 322 / 188 / 0 / 0 (same draw read again); 4 not valid circuits | $0.00 |
| [2026-12-07, seed 6925906, fixes 1-6](../results/2026-12-07-semantic-goal-official-s6925906/README.md) | 178 | 85.3% | 69.5% | 70.8% | 34 / 42 / 260 / 165 | $0.59 |
| [2026-12-07, seed 6925906, round 2](../results/2026-12-07-round2-semantic-goal-official-s6925906/README.md) | 178 | 86.0% | 69.8% | 68.6% | 283 / 116 / 56 / 45 (same draw read again) | $0.23 |
| [2026-12-07, seed 328991736, round 2](../results/2026-12-07-semantic-goal-official-s328991736/README.md) | 178 | 88.6% | 75.0% | 63.6% | 55 / 45 / 275 / 146 (34 accepted by DeepSeek) | $0.51 |
| [2026-12-07, seed 328991736, round 3](../results/2026-12-07-round3-semantic-goal-official-s328991736/README.md) | 178 | 88.5% | 74.9% | 63.6% | 388 / 128 / 2 / 4 (same draw read again) | $0.02 |
| [2026-12-07, seed 2564769330, round 3](../results/2026-12-07-semantic-goal-official-s2564769330/README.md) | 178 | 88.4% | 74.8% | 64.4% | 91 / 62 / 231 / 119 (27 accepted by DeepSeek) | $0.41 |
| *New judge (complete wires), local Qwen only from here: not comparable with the rows above* | | | | | | |
| [2026-12-07, seed 328991736, round 3 rules judged again](../results/2026-12-07-oldrules-completejudge-semantic-goal-official-s328991736/README.md) | 178 | 82.6% | 65.1% | 63.6% | 279 / 0 / 242 / 0 | $0.00 |
| [2026-12-07, seed 328991736, round 4 (complete wires)](../results/2026-12-07-round4-semantic-goal-official-s328991736/README.md) | 178 | 82.8% | 65.7% | 63.6% | 279 / 207 / 36 / 0 (same draw read again) | $0.00 |
| [2026-12-07, seed 899961526, round 4](../results/2026-12-07-semantic-goal-official-s899961526/README.md) | 178 | 77.9% | 51.1% | 60.4% | 61 / 16 / 472 / 0; 2 open, 1 not a valid circuit | $0.00 |
| *Judge with UNRESOLVED THINGS (criteria queries, the reply, "be", "how much") and converted eval labels from here* | | | | | | |
| [2026-12-07, seed 899961526, round 4 rules judged again](../results/2026-12-07-oldrules-unresolvedjudge-semantic-goal-official-s899961526/README.md) | 178 | 79.3% | 54.7% | 60.4% | 239 / 0 / 312 / 0; 1 not a valid circuit | $0.00 |
| [2026-12-07, seed 899961526, unresolved things](../results/2026-12-07-unresolved-semantic-goal-official-s899961526/README.md) | 178 | 81.0% | 58.8% | 60.4% | 259 / 241 / 47 / 0 (same draw read again); 4 open, 1 not a valid circuit | $0.00 |
| [2026-12-08, seed 263853893, unresolved things](../results/2026-12-07-semantic-goal-official-s263853893/README.md) | 178 | 80.6% | 56.2% | 56.6% | 152 / 39 / 392 / 0; 2 not valid circuits | $0.00 |

## Fresh evaluation pool

**Why (owner, 2026-12-08).** The old pool came from the syntax side and could have reached training indirectly. An audit
measured it (1,780 rows, 2026-12-08; `webmeet-dataset/tools/fresh-eval/neardup.py` and `audit-ids.py`, records in
`$SOP_NLU_LOCAL_DATA/fresh-eval/audit/`). Texts were compared after normalisation (lower case, every run of
non-letters one space): *same text*; *near copy* = word 3-gram Jaccard 0.6 or more; *sentence found* = a sentence of
5 words or more of the eval text is a whole training text or a sentence of one. *Same conversation* = its WildChat
conversation hash, oasst2 message tree or GSM8K row id is named in a training folder. Training side: `syntax/train/`,
`semantic-goal/train/` and `examples/`, the training and dev texts of every brainVSS record build (v3 to v24), the
syntacticSegmenter pretraining corpus, the segmenter heads' and hint heads' data.

| Part of the old pool | Rows | Same text | Near copy only | A sentence found | Every sentence found | Same conversation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `benchmark-1`, oasst2 | 38 | 16 | 6 | 30 | 28 | 30 |
| `benchmark-1`, WildChat | 30 | 0 | 7 | 11 | 3 | 0 |
| `benchmark-1`, MT-Bench, IFEval, GSM8K | 32 | 0 | 1 | 1 | 0 | 0 |
| `real-pending-eval`, oasst2 | 132 | 84 | 13 | 118 | 117 | 132 (123 the same message) |
| `real-pending-eval`, WildChat | 68 | 39 | 8 | 65 | 61 | 67 |
| `real-pending-eval`, GSM8K (train split) | 61 | 0 | 7 | 59 | 57 | 59 |
| real turns, WildChat | 368 | 0 | 44 | 71 | 18 | 0 |
| real turns, oasst2 | 184 | 0 | 7 | 5 | 1 | 2 |
| real turns, IFEval and transfer | 527 | 0 | 0 | 3 | 0 | 0 |
| real turns, MT-Bench, GSM8K test | 340 | 0 | 0 | 0 | 0 | 0 |
| **All** | **1,780** | **139** | **93** | **363** | **285** | **290** |

What it shows: the `real-pending-eval` rows were turns of the syntax training pool (`syntax/train/general/real-turns-pending/`),
whose pieces are syntax training rows and brainVSS and segmenter training texts. The near copies among the real
turns are mostly shared prompt templates (the Midjourney prompt generator, travel-guide and story templates) of other
WildChat conversations that are training rows. The WildChat real turns are all in the held-out bucket the segmenter
pretraining left out. Beyond the texts, the pool was used to choose: every brainVSS install was decided on the frozen
official v3 scores (5,250 pieces cut from the 1,600 real turns), the 28,627 targeted rows of c24 were chosen by the
constructions c23 got wrong there (no evaluation text in them), and the goal rules were fixed round after round on the
same official semantic-goal draws (rounds 2-4, fixes 1-6). The selector and chooser of brainVSS were fitted without
official v3 texts, and the hint heads' data leaves the eval pool out.

**The fresh pool.** `webmeet-dataset/semantic-goal/eval/fresh/` (its README has every count): 3,000 real user turns
from sources and parts never downloaded before, checked against all our data (every layer of the dataset with eval,
verdicts and legacy, the raw downloads, WildChat-1M, the qa-pipeline downloads, the training texts of local-data, the
run folders: about 104 million strings): same text, near copy, or half of its sentences found -> left out; also left out:
credentials, contact details, code, tables, markup, other scripts, non-English, pasted transcripts, and near copies
inside the pool.

| Source | Licence | Rows | With context | Long | Short |
| --- | --- | ---: | ---: | ---: | ---: |
| WildChat-4.8M, two shards of 2025 (after WildChat-1M) | ODC-BY 1.0 | 1,400 | 250 | 372 | 778 |
| Arena Human Preference 140k, one shard, user prompts only | CC-BY-4.0 | 900 | 150 | 200 | 550 |
| HH-RLHF helpfulness test files (only helpful-base train was used before) | MIT | 700 | 300 | 30 | 370 |

Built by `tests/benchmark/semantic-goal/fresh-pool.mjs` after the dataset's `tools/fresh-eval/extract.py` and
`neardup.py`. Its path has a folder named `eval`: every training and data-building script refuses or skips it
(`lib/dataset-paths.mjs`; `heldOutTexts`, `evalInputs`, the cutter's evaluation texts and the hint data all hold its
texts; `tools/layers.mjs check` fails when an input of it is a training input or a syntax training message).

**The old pool afterwards (owner, 2026-12-08).** Its 760 rows with a validated goal became training rows
(`semantic-goal/train/<source>/`, 100 `benchmark-1`, 573 `official-eval`, 87 `real-pending-eval`), and their 643
real turns left the syntax benchmark pool (957 turns left) for `syntax/train/general/real-turns-from-eval/` (2,103
pieces with an accepted reading); `tools/eval-to-train.mjs`. The 174 rows with nothing validated stay in
`semantic-goal/eval/<source>/` (`--pool old`). **Released for training** (owner, 2026-12-08): copies of these texts
in the old official run folders no longer keep them out: `lib/dataset-paths.mjs` `releasedTexts` (the moved inputs,
contexts and their pieces, less anything still in an eval folder of the dataset) is skipped by every exclusion built
from the held-out places (`heldOutTexts`, the segmenter's `loadExcluded`, the hint data, the cutter's evaluation texts and
pools, the rVSS and brainVSS record filters). Checked: 752 of the 760 moved rows and 1,987 of the 2,103 moved pieces are
now usable (the rest equal a text or piece still held out, such as a short reply also said in a remaining turn); all
957 remaining real turns and all 3,000 fresh rows stay excluded. Official v3 and the v4 runs so far are therefore no
longer held-out measures for models trained after 2026-12-08 ([official benchmark](../validation/official-benchmark.md)).

## Open points for the owner

1. **Decided (owner, 2026-12-04):** a request and the thing it must deliver may be `query` or `task`; both are accepted ([settled case 18](form.md#settled-cases)). A new thing in a statement is `info`; a thing that should already exist is `query`.
2. **Plural decided (owner, 2026-12-04):** a plural with no number is `quantity=several` and gets a wire ([settled case 19](form.md#settled-cases)). Known or new and the speaker's nuances decided too (owner, 2026-12-04: keep every nuance, as semantic values, not words): [settled cases 20 and 21](form.md#settled-cases), keys `focus`, `certainty`, `emphasis`, `attitude`.
3. **Decided (owner, 2026-12-07):** a request wrapped in a wish ("I want you to write a poem") keeps both: the task is the goal and the wish is a `desire` wire linked by `given` (see [The kinds](#the-kinds)).
4. **Decided provisionally, for review (cases 10, 14 and 17 confirmed by the owner on 2026-12-06: a reference not found in the text is marked as outside the text, never guessed):** the 17 open questions of benchmark 1, each settled by one rule in [Settled cases](form.md#settled-cases). Two change the schema without a new key: `quantity` takes `more` and `less`, and `aspect` may be given twice (perfect progressive). The checker now accepts a statement named in `given` that comes after the request in the same text. The training rows written by Codex follow these rules.

## Standard, new here, particular

**Standard.** Events with roles, thematic roles, meaning graphs without grammar words, new and known things, dialogue acts: see the table in [Research this follows](research.md#research-this-follows).

**New here.** The type of every wire, also of a described thing, says what a later stage must do with it. The circuit of each goal is complete by itself. No linking word stays as a key: every link is a standard role, and order or position is a `relation` value on the thing's wire ([settled case 23](form.md#settled-cases)).

**Particular.** The examples are English and were written by hand; labelled real sessions will replace them.

---

Next: [Values, roles and what grammar becomes](form.md) · Up: [Documentation home](../README.md)
