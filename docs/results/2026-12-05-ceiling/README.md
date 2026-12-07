# Label ceiling, judge noise and the NLU failures of brainVSS c17ns (2026-12-05)

Two questions about official benchmark v3 (`../2026-12-04-official-3/`), CPU and DeepSeek only:

1. **Label ceiling.** How many of the training labels brainVSS learns from does the same judge accept? If the judge
   rejected many of them, the reader could not pass the benchmark by learning them.
2. **NLU failures.** Why are the 144 NLU messages that the installed reader c17ns gets wrong (91.0% = 1,456 of 1,600)
   rejected, and which kind of fix reaches each cause?

Judge everywhere: DeepSeek `deepseek-v4-1-flash-1017` through Mistral Vibe, thinking low, the verdict mode of
`tests/benchmark/syntax/codex/judge-batch.mjs` with `--rows 50` (the official v3 packets r7-r12 use exactly this). Total
spend: 13 calls, about 295k input and 246k output tokens, about $0.5.

## Results in short

| Measure | Result |
| --- | ---: |
| Training labels accepted (400 sampled rows) | **98.0%** (392 of 400; about ±1.4 points) |
| of them NLU-style messages (300) | 97.7% (293) |
| of them real-text segments (100) | 99.0% (99) |
| c17ns circuits accepted in r10, accepted again (100) | **90.0%** (90) |
| c17ns NLU circuits rejected in v3, accepted by a DeepSeek re-judge (144) | **59.0%** (85) |
| of them rejections from cached Codex verdicts (v2 and earlier official runs, 107) | 67.3% (72) |
| of them rejections from v3 verdicts (Codex or DeepSeek, 37) | 35.1% (13) |

- **The labels are not the ceiling.** The judge accepts 98% of what brainVSS trains on. Of the 8 rejected rows, 5 look
  like real label errors (an "agreement" row where spaCy and rVSS both wrote "align with ..." as declarative; "in 15
  minutes" tied to "Elli"; "to the vet" tied to "crying"), 2 are a convention the judge does not share ("thank you very
  much" held as `discourse`), 1 is a time expression convention ("6:30 p.m." as one head). A caution: most training
  labels were themselves chosen by a judge, so a high rate is expected, and DeepSeek is the more lenient of the two
  judges (below).
- **The judge is noisy at the boundary.** 10 of 100 circuits it accepted in r10 are rejected when judged again in
  another batch. The r10 circuits are the new readings of c17ns, so they are harder than average; on easy circuits the
  flip rate is lower. The reverse direction is worse: of the 144 rejected NLU readings DeepSeek now accepts 85.
  Most of those rejections (107) are cached Codex `gpt-6.2-sol` verdicts from earlier runs; Codex is the stricter judge
  (for example it rejects a stranded "from" held as a modifier, DeepSeek accepts it, and the training labels side with
  Codex 2,999 to 119). Even on the 37 v3 rejections, 13 flip.
- **What this means for the NLU number.** NLU 91.0% is measured by a mix of two judges with different strictness, and
  either judge flips about 1 verdict in 10 near the boundary. With one judge (DeepSeek alone) c17ns would score about
  95% on NLU without any change to the model; that would be the lenient judge, not progress. The gap to 95-99% is
  of the same size as the measurement noise, so gains below about 2 points on NLU cannot be told apart from noise
  unless the protocol is fixed (see action 1).

## Question 1: how the sample was made

- Records: `$SOP_NLU_LOCAL_DATA/brainvss/e1/v16ns/train-src.jsonl` (the c17ns training source, 933,987 lines: the distilled
  NLU-style set `distill24s.jsonl`, 805,173 lines, then the 64,407 real-segment rows of `real.jsonl` twice).
- `sample-training.py` (seed 20261205; writes `sample-lines.jsonl`, not kept: rerun to rebuild): 300 distinct texts drawn over the line positions of the distilled part (so a
  row repeated in training weighs as in training) and 100 distinct texts from `real.jsonl`.
- `make-packets.mjs`: each row's training moves are replayed into the circuit brainVSS actually learned
  (`replay` of `strategies/rvss/hierarchy-checks/v2/oracle2.mjs`, as `strategies/brainvss/e1/write.mjs --gold` does);
  all 400 replay and pass `validateSyntax`. Packets `packets/train-01..08.csv` (n, text, sop), index
  `packets/train-index.jsonl` (origin, file, row).
- `make-control.mjs`: 100 of the 244 c17ns circuits accepted (L8) in packet r10, seeded shuffle, `packets/control-*.csv`.
- `summarize-ceiling.py` writes `ceiling-verdicts.jsonl` (every judged row with its verdict, keyed by text).

Acceptance by how the label was made:

| Part / accepted by | Accepted |
| --- | ---: |
| NLU-style, `agreement` (spaCy and rVSS agree) | 50 / 50 |
| NLU-style, `judge` (a judge picked one reader) | 107 / 109 |
| NLU-style, `written` (written by a model, judged) | 70 / 71 |
| NLU-style, `pick` (one of several judged circuits) | 41 / 44 |
| NLU-style, `codex` (written by Codex) | 25 / 26 |
| real, `agreement` | 47 / 48 |
| real, `judge` | 24 / 24 |
| real, `judge-codex-written` | 15 / 15 |
| real, `judge-deepseek-written` | 13 / 13 |

Control rejections (the 10 r10 acceptances that flipped) are mostly long or odd real pieces: a quoted question,
"Greetings dear ChatGPT" (form of address), a shell path, keyword lists in quotes, a "*highlighted section*" span.

## Question 2: causes of the 144 rejected NLU messages

`dump-nlu.mjs` finds them with the verdict lookup of `tests/benchmark/syntax/official/score-v3.mjs` (lines copied) and
writes `nlu-rejected.jsonl`; `classify-nlu.py` holds one main cause per message, read by hand next to the judge's note,
and writes `nlu-causes.jsonl` (text, verdict, note, cause, whether the verdict is doubtful, a comment, spaCy's verdict,
and the DeepSeek re-judge). Grades: L3 (wrong structure) 89, L1 (wrong clause form) 47, L5 6, L4 1, L6 1.

| Cause | Messages | spaCy accepted | judge doubtful | DeepSeek re-judge accepts | Who can fix it |
| --- | ---: | ---: | ---: | ---: | --- |
| clause form (finite/nonfinite, declarative/interrogative, copula or auxiliary) | 21 | 15 | 2 | 6 | model (context) |
| part of speech of a known word | 20 | 14 | 0 | 7 | model (context) |
| attachment / argument role | 16 | 13 | 2 | 12 | model, some judge |
| stranded preposition or "to" at the end ("where ... from") | 15 | 11 | 0 | 14 | model (data already right) |
| disfluency, self-correction, restart ("um", "no wait", "I mean") | 13 | 8 | 0 | 11 | model (data right for um/uh), data for corrections |
| fixed phrase, abbreviation, number expression | 11 | 6 | 0 | 6 | data + model |
| judge / convention | 11 | 8 | 11 | 9 | judge rules |
| noun-phrase boundary (split or merged) | 11 | 9 | 1 | 4 | model |
| odd text (typo, broken grammar, speech noise, template) | 7 | 4 | 0 | 3 | mostly none |
| coordination | 7 | 4 | 0 | 4 | model |
| quotation, name, title | 5 | 1 | 0 | 5 | data |
| form of address ("alexa ...") | 4 | 1 | 2 | 2 | data (labels split) |
| clause boundary of a run-on | 3 | 1 | 0 | 2 | model |
| all | 144 | 95 | 18 | 85 | |

Examples (the c17ns error in brackets):

- **Clause form.** "The hotel called and said ..." ("called" nonfinite); "today i had a meeting with george"
  (interrogative); "when was the bolshoi theater constructed" ("was" verb, "constructed" a second clause); "Go to
  Ticketmaster and buy 2 tickets" ("buy" nonfinite). Doubtful: "I am done with my workout" (copula or passive, both
  defensible).
- **Part of speech.** "How long does an item I bought show as pending?" ("show" a noun); "google train tickets to
  washington" and "Order meal please" (the command verb held as a dependent); "look up the map to stores near me"
  ("stores" a verb); "add a shopping trip to park meadows mall" ("park" a verb).
- **Attachment / role.** "What do you need to verify my identity?" ("What" on "verify"); "remind me of the dentist
  appointment" ("of" tied to "me"); "Read me the messages Stephanie sent me" ("messages" subject of "sent").
- **Stranded preposition.** "Where do you get your exchange rates from?", "what are the train times for", "How long do
  you hard boil eggs for": the final preposition held as a clause `modifier`. The training labels write a relation
  with the wh-word in 2,999 such rows and a modifier in 119, so the data is right and the reader does not learn it.
- **Disfluency.** "tickets to the Luke Bryan concert in uh September", "Check my um DoorDash order status" ("uh"/"um"
  a dependent; the training labels hold them as `discourse` 5,062 times, owner decision 2026-12-02);
  "Write an email to John Smith, no I mean to Jonh Jones and attach ..."; "Show all the show me all the installed apps".
- **Fixed phrase / number.** "top up", "get together", "pick up" as nouns; "a. s. a. p.", "N. Korea" (split at the
  period, "Korea" an imperative); "from low to high"; "to be able to".
- **Judge / convention.** Time expressions: the judge asks for "am" as head in "6am" (one word, cannot be split) and for
  the clock time as head in "9:00 am", "5:30 PM", "11 am", while the training labels make "am"/"PM" the head 30,928
  times against 3,630. Embedded questions: "tell me what are they about" rejected for one form, "tell me how can i
  remove the item" and "So tell me what when is my meeting" for the opposite form. "the water and light bill", "a black
  and white filter": "and" held as a `dependent`, as 2,491 training rows do.
- **Noun-phrase boundary.** "Give the polar bear zebra stripes" (two objects merged), "the daisy goodwin book" and "the
  media Room" split.
- **Form of address.** "alexa please save ..." with "alexa" a complement of "save"; the training labels hold a leading
  "alexa" as `discourse` in 70 rows and as its own nominal in 60, so the data does not decide.

What decides each cause (counts of the 144):

| Decidable by | Causes | Messages |
| --- | --- | ---: |
| better model (the training data already has it right; per-word decision in context) | clause form, part of speech, stranded preposition, um/uh, noun-phrase boundary, coordination, run-on, most attachment | about 100 |
| better or more consistent data | fixed phrases, quotations and titles, form of address, self-corrections ("no wait", "I mean") | about 25 |
| judge rules / conventions | time expressions, embedded questions, "and" inside a nominal, declarative order with "?" | 11 (plus judge noise elsewhere) |
| not fixable (broken input) | typos, speech-recognition noise, templates | 7 |

The NLU picture matches the prose diagnosis (`../2026-12-05-c17ns-diagnosis/`): the largest share is a per-word
decision that the three words around it settle (part of speech and clause form: 41 of 144, 28%), and spaCy, which
decides part of speech in context, is accepted on 95 of the 144.

## Ranked: what would move NLU and normal text most

1. **Fix the measuring protocol before the next model decision** (judge, not model). One judge for all verdicts
   (today NLU mixes cached Codex verdicts with DeepSeek ones), the open conventions written into
   `tests/benchmark/syntax/rules.md` (time expressions, "and" between noun modifiers, embedded inverted questions,
   "thank you" as discourse, a leading name as address), and every borderline verdict judged three times with the
   majority kept. Expected effect: the NLU number moves by up to +3 to +4 points by itself, normal text by an unknown
   but similar amount; more important, a 1-2 point gain becomes measurable. Cost about $3 for both parts with DeepSeek.
2. **Contextual part of speech and clause form in the model** (model). 41 of the 144 NLU failures (28%) and about 37%
   of rejected normal-text pieces; spaCy gets most of them. The prose diagnosis' fix 1 (a per-token category decided in
   context, including finite / nonfinite / copula) is also the first NLU fix. Estimate +2 points NLU, +5 to +6 normal
   text.
3. **Make the reader learn what the data already says** (model + training focus). Stranded prepositions (15) and
   um/uh (5 of the 13 disfluencies) are written right in thousands of training rows and still read wrong: check why
   (training weight of these rows, the move sequence for a relation whose `to` comes before its marker) and give them
   a targeted focus set from training text. Then data for what is thin: self-corrections, fixed function-word phrases,
   abbreviations with periods, quoted titles; and make the "alexa" labels consistent (70 vs 60). Estimate +1.5 to +2
   points NLU, +1 to +2 normal text.

The training labels themselves need no general cleaning (98% accepted); the 5 real errors found in 400 rows suggest
about 1% label errors, too few to explain the gap.

## Files

| File | What it holds |
| --- | --- |
| `sample-training.py`, `make-packets.mjs`, `make-control.mjs` | the samples and judging packets |
| `packets/` | packets (`train-*`, `control-*`, `nlurej-*`), their DeepSeek verdicts and logs, the indexes |
| `summarize-ceiling.py`, `ceiling-verdicts.jsonl` | acceptance counts; every judged training and control row |
| `dump-nlu.mjs`, `nlu-rejected.jsonl` | the 144 rejected c17ns NLU readings with verdict, note and spaCy's reading |
| `classify-nlu.py`, `nlu-causes.jsonl` | the hand classification and the DeepSeek re-judge per message |
