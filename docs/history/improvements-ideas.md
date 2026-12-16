[Home](../README.md) › History › Archived reader notes

# Research journal through December 2026

Historical record. See [known failures](../../known-failures.md) for current issues and regression cases.

A working journal of the syntax-schema work: where things stand, what is being done now, and what could be done
next. It is updated with every stage and committed with it, so the history of the plan stays in git.

## Goal

Every formalization strategy of this repository writes the `syntax` schema (docs/syntax-schema.md) with no
dependence on external knowledge worlds, from syntactic analysis only. The measure is the share of messages
whose circuit a judge accepts (L8, or equal to the label: L9, or replacing it: L10). The aim is as high as
possible, ideally over 99%.

Syntax status and open ideas (2026-12-07): [docs/brainvss/status-and-ideas.md](../brainvss/status-and-ideas.md).

## Current readers (2026-12-03)

spaCy, rVSS and brainVSS are the active readers. hmm-rules retired 2026-12-03 (official GOAL 56.3%); see git history. The two trained readers keep using the shared station model.

## Historical snapshot (2026-11-27, evening)

### Strategies

The work goes on with four strategies at most (owner's decision): they read a message from really different
sources, so their agreement means something.

| Strategy | Details |
| --- | --- |
| spacy | **Source of the analysis** spaCy dependency parse + our rules (former spacy-beam)<br>**Benchmark (random 1%)** 89.6%<br>**State** active; two rounds of general repairs (a55e33f, 0a7bb62) |
| distilbert | **Source of the analysis** DistilBERT trained on syntax circuits only<br>**Benchmark (random 1%)** 77.3%<br>**State** experimental; syntax-v3, trained on the grown labels (83,619), benchmark held out |
| prolog | **Source of the analysis** hand-written grammar<br>**Benchmark (random 1%)** 61.7%<br>**State** experimental (owner: do not improve for now) |
| z3 | **Source of the analysis** constraint model<br>**Benchmark (random 1%)** 59.3%<br>**State** experimental |

Left out of rounds and benchmark (too close to one of the above, code kept): spacy-direct, spacy-beam,
neural-dependencies, neuro-selector, selector-distilbert, neuro-prolog, neuro-z3, prolog-example-transfer.

The benchmark: docs/results/2026-11-27-syntax-benchmark-random, 1,831 messages drawn at random from the whole
dataset, every circuit of the five strategies judged (5,858 distinct circuits). VSS scored 84–87% on the small
files of the first two conversion rounds; the dataset as a whole is dominated by long drawing and chart
messages, where it does worse.

### Dataset

- webmeet-dataset/semantic/ and webmeet-dataset/syntax/train/ mirror each other (238 files, at most 1,000
  messages each; `tools/layers.mjs check`).
- 83,619 of 183,497 messages have a syntactic circuit (45.6%; 33.8% before the refilled conversion): 78,063 by
  agreement of VSS and spaCy, 5,524 accepted by a judge, 32 written by a judge. The others have an empty cell.
  By area: calendar 77.0%, document 53.8%, drawing 47.3%, diagram 40.3%.
- A judge read a random 2% of the agreement circuits: first conversion 10 of 1,154 rejected (0.87%, key up to
  the start of marked relations); refilled conversion with the wider key 2 of 433 rejected (0.46%).
- The syntactic files are the only store of labels; the registry (syntax/verdicts/) keeps only
  what a judge read or wrote, with the reasons.

### Rules added to VSS today (all checked on 8,000 accepted circuits and on the judged benchmark)

- No adjectives or particular phrases in the word lists; learned word pairs and general rules instead.
- Grading words, quality words before linking words, particles, naming participles, mentioned words, lists
  of names, comma asides by learned likeness, embedded questions tied to their verb.
- From the calendar analysis: helping verbs and their subjects, words seen only as things are no verbs,
  capitals keep names, day words, "-ing" after a linking word, comma series.
- From the diagram analysis: where a nominal ends (plural nouns, nominals after a linking word, graded forms).
- From the drawing analysis (first part): the frame fixes the verb (modals, "like"), embedded questions state.

### Measured and dropped

- Counting word kinds (verb, thing, quality) also from the accepted circuits: changes 41 of 1,831 benchmark
  circuits with no net gain. Word counts alone do not help; the tagging of words in context does (see the
  lever trials below).
- Relating "goes" to "go" in the stem rule: the retrained model shifted unrelated readings; dropped.
- Families of strategies that read the same parse agree with each other on 77–100% of messages and repeat the
  same faults: agreement needs different sources.

## Done since the first version of this journal

- 2026-11-27: the strategy `vss` is renamed `hmm-rules` (owner's decision): it is a hidden Markov model learned
  from raw text plus general rules over function words, and had only kept the name of the vector-symbolic
  reader it started as. Folder `strategies/hmm-rules/`, export `hmmRules` (`vss` kept as an alias), tests
  `tests/hmm-rules*.test.mjs`, docs `docs/hmm-rules/`. Old run folders (`vss.jsonl`), registry lines and
  labels that say `vss` are read as `hmm-rules` through one alias table (`strategyAliases` in
  tests/benchmark/syntax/lib.mjs); the dataset's `source` cells now say `hmm-rules`. spaCy is the one active
  strategy; hmm-rules, DistilBERT, Prolog and Z3 are experimental (measured, kept runnable, not improved for
  now); the real vector-symbolic reader, `rvss` (strategies/rvss), is being built.
- spaCy: general repairs in the layer that writes its circuits (commit a55e33f): capitalised verb forms
  inside a sentence are names, the first word of a verbless clause before a determiner is its verb, embedded
  questions state, "let's", "everything else", "from now on", numbers joined by a preposition, adjectives
  made heads after nouns. Rewritten from cached parses: 118 of 320 rejected benchmark circuits change, 93 of
  1,511 accepted change; to be judged. Still open: a first word followed by a lowercase noun ("book design
  review") stays a noun, since the parser gives no verb reading and its beam varies only the arcs.
- Judges' rules: "let's add", "everything else" and embedded question clauses settled (a81dd93).
- Note for the generality audit: the spaCy writer names "left" in "left of" (a direction word, borderline
  like left/right in the VSS legend); all its other literal words are prepositions, pronouns, determiners
  and adverbs.

- DistilBERT retrained on the current labels (syntax-v2, benchmark messages held out): 73.0% of development
  messages equal the gold circuit (61.3% for the previous checkpoint). Its new benchmark circuits are being
  judged together with the repaired spaCy's (packets 36-42 of the benchmark run).
- Lever study for VSS ($SOP_NLU_RUNS/2026-11-27-vss-levers-study, read-only, 7 agents). Findings:
  - The faults left are a long tail: 17 rule groups of 5 to 32 messages each (of about 520 rejected); five
    have measured prototypes (sentence ties, causative verb + object + bare verb, compound nouns, the opening
    command verb, participles after a comma).
  - With VSS's stations forced to those of an accepted circuit, the study first estimated at most +2.7 points
    (it counted only circuits already judged). Once the new circuits were judged, 170 of the 401 rejected
    messages tried with forced stations became acceptable: up to about +9 points. Correction: the tagging of
    words matters much more than first thought.
  - Learned levers, estimated on the benchmark: a station prior from the accepted circuits +1.4 points;
    learned linker decisions +0.3; a table of evidence from spaCy and DistilBERT +1.1 to +6 (depends on unread
    circuits); reranking VSS readings +0.1.
  - Trials judged (docs/results/2026-11-27-vss-lever-trials, 791 circuits, against the same copy of VSS):
    plain 68.5%; station prior 69.8% (+1.3); DistilBERT evidence on the verb 70.7% (+2.2); DistilBERT evidence
    on the roles of words 72.4% (+3.9). Evidence from a better tagger is a real lever; to keep VSS portable it
    would be distilled into a table VSS reads, with no model at run time.
  - The judge's plan: first the measured rule prototypes, one commit each; then the structural rules; then
    learned decisions where thresholds fail; station-level learning only if the trials justify it.
- A publication that replaces an agreement label now keeps the replaced circuit in the registry as an accepted
  reading (306 such circuits recovered from the benchmark publication); before, it was lost and later runs
  sent it to a judge again.

- Agreement between VSS and spaCy on the benchmark sample, current versions: 23.2% of messages strictly,
  33.5% up to where a relation starts (drawing 38%, diagram 32%, calendar 17%, document 8%); of the 613 agreed
  circuits 603 accepted, 2 rejected. Where they differ (1,218 messages), both circuits were accepted in 515:
  the schema allows several readings (which word heads a name, a number after a noun as dependent or as its
  own nominal, modifier or discourse), and the agreement key counts them as different. A wider key that
  treats the variations rules.md allows as the same could settle many more messages without a judge; an
  agent is building and measuring it (false agreement checked on the judged pairs where only one circuit
  was accepted).

- VSS on the benchmark, step by step (all circuits judged): 65.9% at the first judging; 72.0% after the
  rules of the drawing and diagram analyses (fa46cb7); 75.5% after the measured prototypes of the lever study
  (83fce90: causative verb + object + bare verb, every part of a sentence tied, compound nouns, the opening
  command verb, participles after a comma). VSS is now above DistilBERT (73.1%); spaCy leads with 86.8%.

- Wider agreement key (c8d0a09, option `--key variants`): two circuits count as alike also up to the eight
  choices the judges' rules let pass either way (which word heads a name, a number after a noun, where a
  discourse word sits, let's, left of, quantity phrases, a bit, naming participles). On judged pairs it adds
  182 both-accepted VSS/spaCy agreements on the benchmark and 0 with one circuit rejected; on the conversion
  folders agreement rises from 31.7% to 38.9% of messages (calendar 10.6% to 56.0%). Two candidate kinds were
  dropped because judges rejected one of the variants.

- Two learned methods tried and not adopted (experiments/syntax-learned/README.md):
  - a transition-based parser with an averaged perceptron for VSS, trained on the labels: 55.3% known accepted
    on the benchmark, 63–76% estimated in all (VSS 75.4%); it learns VSS's own conventions, because 91% of the
    labels are agreement labels written by VSS;
  - spaCy fine-tuned on the judged circuits: 64.6–66.4% known accepted with 30–33% unjudged, against 86.7% for
    the base model; it fixes 48 rejected circuits and breaks none among those judged, but the rest looks
    break-even.
  Both need training signal from the hard part of the dataset (judged circuits, rejected ones as negatives)
  before they can help; they may then serve as one more voice beside VSS and spaCy.

- spaCy, second round of general repairs (0a7bb62): 86.8% -> 89.6% on the benchmark. Still rejected, by the
  judge of the 76 new circuits: coordinations with the wrong conjuncts, scene-list items tied without a marker
  instead of joining the 'then' series, relations starting across an 'and', nominals split.

- VSS round of 71f0dd2 (subject-verb agreement learned from the raw text, fronted clauses, comma-set
  nominals, 'one' as head): 75.5% -> 77.2%.
- DistilBERT syntax-v3, trained on the grown labels with the benchmark held out: 73.1% -> 77.3%. More labels
  help it directly; retrain after each large batch of labels.
- spaCy third round of repairs (730c906), with command openers learned from the raw text; being judged.
- The origin of VSS, for the record: the current reader is new; from the earlier vector-symbolic reader
  (repository vsa-semantic-space) it keeps the vector toolkit as a minor helper, determinism, SOP Lang output
  and the words legend/route book/world with new meanings; the sentence state built by binding, role decoding,
  learned gates, per-world readers and abstention were not carried over.

## In progress

- **Complete wires and said-or-inferred (owner, 2026-12-07 evening).** Completeness is now in the schema (core keys
  `content`, `head`, `argument`; needs from `lexicon/en.valency`), checked by `checkComplete` and measured by
  `tests/benchmark/semantic-goal/completeness.mjs`; about 7-8% of the wires of the official runs and of the dataset's
  accepted goals were incomplete, and the old judge accepted them as often as complete ones. Key `inferred` marks values
  taken from the context. Goal rules `fill.mjs` fill doers, objects, distributive "each", left-out nouns, carried time
  and place, and the implied addressee. The official judge has the rule (judge-rules COMPLETENESS; not comparable with
  earlier scores). Next: an implicit-argument head of syntacticSegmenter once the training rows carry `inferred`
  (labels = the inferred keys of accepted circuits: where the filler is, word index / context / speaker / addressee /
  none; today 0 rows carry the key and only ~260 complete training actions take a doer or object from the context, too
  few to train); the owner's open choices: "be" with only a place (no verb), the unseen reply `possessor=assistant`,
  "how much" as `quantity=asked` alone.

- **brainVSS is the default syntax strategy; syntax parked (owner, 2026-12-07).** After official v4 seed 53835861
  (brainVSS c24 normal text 87.9% vs combVSS 87.1%, NLU 97.4 vs 97.9, 21-40 words 78.6 vs 77.1, 41+ 63.6 vs 36.4,
  654 vs 614 ms median) brainVSS is the default, recommended strategy; combVSS stays supported and measured. Syntax work
  is parked (focus: semantic-goal). Where it stands, the causes of the long-piece failures (240 failures by hand: coordination
  scope 53, roles 26, layout 24, attachment 20, clause form 20; cut errors 2) and the open ideas with cost and gain:
  **[Syntax status and open ideas](../brainvss/status-and-ideas.md)**
  (`docs/results/2026-12-07-brainvss-long-errors/`).

- **Four strategies, official v4 (2026-12-06 evening).** Owner: supported = rVSS, brainVSS, combVSS (new, brainVSS +
  rVSS with the chooser; `strategies/brainvss` is now brainVSS alone), spaCy as reference; the rest archived. Official
  v4 draws a fresh 30% of NLU and of the 1,600-turn eval-only real pool every run (`run-v4.mjs`); judging: label/variant
  = L9, reuse, local Qwen judge, DeepSeek only for Qwen's rejections; DeepSeek acceptances of NLU messages published as
  L10. First run (seed 230325456): NLU combVSS 96.7 / brainVSS 95.9 / rVSS 95.4 / spaCy 92.3%; normal text 88.4 / 85.2 /
  82.9 / 87.7%, all within about 1 point of v3. 4,147 L10 variants published. Next: the Qwen route runs for real in the
  next v4 run (about 3,900 circuits, hours on the shared server).

- **Real text first (2026-12-04).** Official benchmark v2, seed 2, is judged by Codex alone
  (`docs/results/2026-12-04-official-2/`). Baseline with whole-input reading, one reading per reader: brainVSS c7
  NLU 89.44%, REAL 30.00%, NLU + REAL 59.72%; spaCy 89.25% / 49.31% / 69.28%; rVSS 86.50% / 29.81% / 58.16%.
  Segment-wise reading, already the library default, adds 5.6 to 7.1 points on the 807 public prompts (brainVSS
  33.7% -> 39.3%; `docs/results/2026-12-03-public-prompts/README.md`). 69% of the rejections on public prompts are
  ordinary grammatical readings inside one sentence, so
  the next training records (v12) add real segments: 62,535 segments are cut from the 25,026 real turns
  (`webmeet-dataset/tools/real-turns/segments.mjs`).
- **Labels for the real segments by reader agreement (2026-12-04, 13:15).** rVSS and spaCy read the pool
  (`webmeet-dataset/tools/real-turns/read-segments.mjs`), `route-segments.mjs` compares their circuits. On the first
  8,260 segments they write the same circuit for 42.5%. Codex judged 977 sampled circuits: the shared circuit is
  accepted 95.0% (285 of 300); where the readers differ, spaCy's circuit is accepted 68.3%, rVSS's 30.7% (both 72,
  spaCy only 133, rVSS only 20, neither 75 of 300); spaCy alone valid 63.5% (47 of 74). Estimated accepted segments
  over the pool: spaCy about 80%, rVSS about 58%. Plan: shared circuits become labels with `accepted_by=agreement`;
  where the readers differ, Codex judges spaCy's circuit, then rVSS's; Opus at low effort writes only the segments
  where neither is accepted (about 14% of the pool), then Codex judges those. The 677 sampled segments become a fixed
  dev set on real segments (`docs/results/2026-12-04-real-segments-dev/`), kept out of training, for a quick measure
  of each new brainVSS checkpoint. Labels go to `webmeet-dataset/syntax/train/general/real-segments/`.
- **v12 records and the next run (2026-12-04).** More epochs and a wider model no longer help on the v11 data:
  internal dev "messages with every move right" is 67.12% for c9, 66.96% after one more epoch (c10), 67.18% and 67.44%
  after one and two epochs with wider kind attention (8 heads, key size 32, `runs/v11-wide-a8k32-e2`). The next run
  (`runs/v12-ka-c11`) starts from c9 with one difference: the real-segment labels added to the training records.
- **Syntax is judged piece by piece (owner, 2026-12-04, 14:10).** A long text is cut into pieces and each piece is
  judged by itself; the "long" and "concat" parts leave the syntax benchmark and become inputs of the semantic-goal
  benchmark. The cutter is checked by unit tests (`tests/sentence-cut.test.mjs`, `tests/document-input.test.mjs`),
  not by the benchmark. The whole-turn re-reading of v2 was stopped and its partial output removed. Official
  benchmark v3 (`docs/results/2026-12-04-official-3/`, in progress): the 1,600 NLU messages and the 1,600 real turns
  of v2; the real turns give 6,029 pieces (median 3 per turn), at most 12 per turn are judged; the whole-turn rate is
  derived (a turn passes when all its pieces pass).
- **Cutter fixes (2026-12-04, commit `0d0f3df`).** Decided by shape, no word list: "King Jr. gave", "J. K. Rowling",
  "p. 12", text in round brackets inside a sentence, an ellipsis before a lower-case word. 50 of the 1,600 real
  turns and 6 of 16,263 NLU texts change, all by joining two pieces. Wrong cuts after abbreviations are rare in real
  text: "fig." occurs 25 times in 888,000 words, so learned abbreviation statistics (Kiss and Strunk 2006) are not
  worth their cost now. Pasted program code without a fence: about 12 of 1,600 real turns.
- **Where brainVSS fails on real pieces: sentence length (2026-12-04, 14:25).** On the 677 judged dev segments,
  accepted by length (brainVSS c9 / spaCy): 1-5 words 78% / 88%; 6-10 words 78% / 93%; 11-20 words 57% / 79%; 21-40
  words 17% / 59%; 41+ words 6% / 12%. Rejections are mostly wrong attachments (grade L3, 169) and a wrong clause
  analysis (L1, 108). The labels by agreement do not cover long sentences: the pool has 16.2% of segments with 21-40
  words and 2.8% longer; the labels by agreement have 3.0% (the first export, used by `runs/v12-ka-c11`, 3.3%); the
  judged labels have 18.9%. So the judging now takes the long segments first (15 to 40 words, spaCy's circuit), and
  the next run after c11 adds the judged labels. Even spaCy's transformer parser gets only 59% of the 21-40 word
  pieces wholly right, so labels alone will not bring long sentences to 95%: a long sentence has to be read in
  shorter units.
- **Measured, no gain: reading a long sentence clause by clause (2026-12-04, 14:40).** A scratch experiment on the
  373 dev segments of 11 words or more, brainVSS c9: cut at a comma or semicolon with "and", "but", "or", "so", "yet",
  at a bare semicolon, or at a leading or trailing clause opened by "if", "because", "when" and the like; read the
  parts alone; compose with one coordination or relation wire when every part reads as one finite clause. Only 109
  segments have such a separator and 62 could be composed; 31 composed circuits equal the whole reading. Of the 31
  that differ (Codex judged the 25 new ones), 5 turn a rejected segment into an accepted one and 3 do the opposite:
  net +2 of 373. The errors are inside the clauses (attachments, clause analysis), not at their joints. Not added
  to the library.
- **Semantic-goal layer (owner, 2026-12-04; parallel to the reader work).** The layer above syntax: per input of a
  session, separate circuits of kind info, query or task, each usable alone by a later planning stage. Draft 0 (on
  disk: `docs/semantic-goal/README.md`, `schemas/semantic-goal/schema.sop`, checker, session, rules baseline, 14
  seed rows) kept the syntax wires and one `anaphora` wire per reference; the owner rejected that form. Under
  discussion with the owner at first, now draft 1 (see the next entry): the layer's own goal-oriented wires only; a value is one word
  or a reference to a wire (never a wire per word, never several words in one value); a reference is decided, so
  the referring word disappears (speaker words become `user` / `assistant`); a linking word becomes a key of the
  wire it qualifies; a described thing that must be looked up is itself a `query`. Unlabelled real sessions for the
  layer: 2,996 rows in `webmeet-dataset/semantic-goal/train*` (291 held out); on 300 of them the draft-0
  rules baseline wrote 1,239 goals, and pasted code, lists and stories read as many goals were its largest failure
  (`tests/benchmark/semantic-goal/README.md`).
- **Semantic-goal draft 1 (2026-12-04, 14:15).** The owner confirmed the direction: real semantics, nothing of the
  grammar left (tense, aspect, modality, polarity; standard roles; `user`, `assistant`, `asked`), one word per
  value, described things typed by what a later stage does with them. On disk: the specification
  (`docs/semantic-goal/`), the schema, 26 seed rows (41 circuits), the checker and the session
  (`lib/semantic-goal.mjs`, `lib/goal-session.mjs`), and the rules baseline as decision tables in SOP files
  (`lexicon/en.goal/`) applied in three passes (each clause; references; types and links;
  `strategies/goal-rules/`). The baseline writes 34 of the 41 seed circuits exactly; the 7 misses need the meaning
  of a noun ("in Rome" is a place, "for 3 hours" a duration). On 300 real rows the rules log the choices they cannot
  make: role of a linking word 657 (621 with several candidates), what a pronoun means 306 (259), which earlier
  statements bear on a request 348 (107). These are the decision points for a small trained scorer on brainVSS
  vectors; an end-to-end model only if this stops improving. In progress: benchmark 1, 100 held-out real rows
  (40 long, 30 medium, 30 with context) with written and judged circuits, an overlap score in the manner of Smatch,
  and the baseline measured on them (`docs/results/2026-12-04-semantic-goal-1/`); then 1,000 rows.
- Waiting for the Codex subscription (5% left on 2026-12-01; owner: use it only when absolutely needed). Then:
  judge the waiting readings of the best brainVSS (v8a-ls with 1-3 readings: 80 waiting, GOAL 89.1-94.1%), and
  improve the dataset from L10 verdicts (plausible new circuits become extra variants). A superficial review of
  its 94 rejections (`$SOP_NLU_LOCAL_DATA/brainvss/v8als-review/rejected.txt`) found the judge right on most; 4-6 borderline
  ("Help." as an exclamation, a trailing "Why?" as its own fragment, a declarative ending in "?", question words
  left in place) that a convention decision could settle.
- Cheaper judges (2026-12-02, `$SOP_NLU_LOCAL_DATA/brainvss/vibe-judge/README.md`, `$SOP_NLU_LOCAL_DATA/brainvss/claude-judge/README.md`):
  blind against 170 Codex verdicts, vibe models (GLM-5.3, DeepSeek-v4-flash, Mistral Large) accept 21-34% of
  Codex rejections; a Claude (Opus) agent judging by hand 11% (7-18%). None can accept circuits for a >99% claim;
  their rejections agree with Codex 92-100%, so they can filter. GOAL stays known-verdict ranges until Codex.
- Judge conventions settled (owner, 2026-12-02; `$SOP_NLU_LOCAL_DATA/brainvss/rootcause-128-2026-12-02.md` fix 1): four
  settled cases added to `tests/benchmark/syntax/rules.md`, the way most labels write them: the fragment of an opening
  nominal may be written as the last wire (about 6,100 training labels do so, against about 1,250 that write it
  first); "from high to low order" with "low" a dependent of "order" (188 of 201 training rows); "row M standard seats
  please" passes with "row" as verb or as a noun; a range like "10-12" after a noun counts as a number. 14 rejected
  readings of the official run (all readers) judged again by Codex (packet 54): 12 now accepted. brainvss-kac2gb
  goes from 1,471 to 1,474 of 1,600 accepted (GOAL 91.9% -> 92.1%; 125 rejected, 1 waiting). The other cause-e
  messages (#29, #56, #74, #95) were left: there the judge agrees with the labels.
- brainVSS error types in the judged rejections (Claude judge, 270 rows), the systematic ones first:
  auxiliary + main verb split or the wrong verb ("is it raining", "What is the weather like"); "'s" or a noun made
  a verb ("each product's manufacturer", "today's schedule"); a verb lost inside a noun phrase (nvBench "group by",
  "bin ... by", "Visualize" held as nouns); nvBench relative clauses written as questions ("For those employees
  who ..."). Then attachments of relations, coordination scope, particles held as linking words.
- At the end of the work: commit the best brainVSS model (slim file, ~24 MB) and rVSS d20 was installed on 2026-12-01.
- brainVSS on the GPU (2026-12-01 evening): --loss-share is the base now (v8a-ls); v8b-ls (one more epoch), then
  v8a-ls-srl and v8a-ls-os (full-budget second chances of --starread-lin and --one-softmax). RUNS.md has the rows.

- Documentation rebuilt as a hierarchical Markdown wiki in docs/ (workflow).

- **State at 2026-12-04 22:45 (before a context compaction).**
  - Installed brainVSS: `v14-ka-c13-slim` (c13). Official benchmark v3 (`docs/results/2026-12-04-official-3/README.md`): NLU 90.8%, real pieces 67.1%, 21-40 words 35.5% (spaCy 82.3% / 67.7%).
  - Running: `runs/v14-ka-c14` (second epoch of v14 records from c13, `$SOP_NLU_LOCAL_DATA/brainvss/e1/v14/train-c14.sh`). A background script then exports `v14-ka-c14-slim`, reads v3 as `brainvss-c14`, has DeepSeek judge the new circuits (packets r7) and scores (`judging/c14.log`). Install c14 only if it beats c13 on NLU and real pieces.
  - Capacity diagnosis (`docs/results/2026-12-04-brainvss-capacity/`): D = 1024 does not saturate; long-sentence errors come from far attachment and unseen constructions (lists of 10+ members), adding up over many decisions. Next for brainVSS: Codex-written labels for 41+ word sentences and long lists, judged by DeepSeek; then a proposal (to show the owner first) for reaching an open phrase far back.
  - Judges: syntax judging goes to DeepSeek Flash through Mistral Vibe (`judge-batch.mjs --engine vibe`, agrees with Codex 49/50); semantic-goal judging stays on Codex, with the DeepSeek seven-check list (`tests/benchmark/semantic-goal/judge-checklist.mjs`) as a pre-filter (owner approved, to save Codex). DeepSeek is also a good closed-choice classifier (87% on roles).
  - Semantic-goal: owner decisions of 2026-12-04 in docs/semantic-goal/form.md settled cases 18-23 (query or task both accepted; plural quantity=several; known things a query wire; nuance keys focus, certainty, emphasis, attitude, degree; no linking-word keys: roles from the schema plus `relation`, `whole`, `unit`, `rate`, `standard`, `concession`, `exception`). Training rows: webmeet-dataset/semantic-goal/train/ (4,142 rows, converted to the new form, stamped `converted`; 2,698 accepted under old rules need re-judging through DeepSeek checklist then Codex; rejected ones rewritten).
  - Running: `docs/results/2026-12-04-semantic-goal-route2/` (3,000 sentences from all sources: rules write, DeepSeek checklist, Codex judges what passes). Its rows use the old linking-word keys: convert them with `tests/benchmark/semantic-goal/relations.mjs` (needs a JSONL input mode) before storing. `store-train.mjs` undoes the conversion if re-run: run `relations.mjs collect` and `apply` after it.
  - Rules baseline: 46% / 43% complete rows on the rules-only sets (from 29% / 23%); remaining errors need noun meaning (owner forbids nouns in rules) -> trained scorer at the decision points, trained on the rows above.
  - Owner reviews pending: the 16 provisional semantic-goal decisions 1-17 (case 7 superseded by 21).

## Next steps, in order

**First measurement on the official benchmark (NLU, all 16,000, judged by Codex Sol; docs/results/2026-11-29-nlu-benchmark/):**
GOAL spaCy 86.3%, rVSS a19b 71.5% (never trained on nlu: the honest gap is 15 points), brainVSS r0b 63.4% (inherits
rVSS's grouping). Two-reading rule: acceptable among readings 90.0%, single readings acceptable 96.2%, 1.47 readings.
Weakest source for all: nvBench chart requests (spaCy 57.1%). Sol-Astra agreement on 300 verdicts 94.0%. The 98% target
on NLU is far: spaCy needs +12 points; the readers' data (varied general corpora being labelled) and the text star (E7)
are the levers.

**Official benchmark script (2026-11-30):** `tests/benchmark/syntax/official/run-official.mjs` (steps prepare, read,
judge, publish, report) makes one run per seed in `$SOP_NLU_RUNS/<date>-official-<seed>/`: fresh 10% of nlu (1,600),
joined texts from 10% of it (8 texts, 160 messages, rVSS streaming with safe cuts, spaCy whole), the 100 held-out long
texts (263 rows); GOAL with L8/L9/L10 (L8 accepted earlier, L9 equal to a variant, L10 judged acceptable in this run),
1-3 readings, single readings and how many are wrong; Codex Sol only with `--judge`, after an estimate; readers that
decode elsewhere hand in files (`--from`). The registry is read only for the run's messages (`readRegistry {texts}`).
Dry run seed 1 (`docs/results/2026-11-30-official-1/`, sample outputs from the 2026-11-29 NLU run, no Codex call):
499 circuits wait for Codex (58 message circuits of the joined texts, 441 long-text rows) in 24 calls, about 470k input
tokens; sample GOAL spaCy 86.8%, rVSS 73.8%, both readings 90.5% (all known from earlier verdicts); joined and long
texts are lower bounds until judged. Next: judge it when the Codex budget allows, then a run per reader change.

**Running on 2026-12-01 early morning (pick up here, newest):**
- Owner's goal (2026-11-30 evening): brainVSS GOAL above 95% on the official benchmark (focus); spaCy above 95% ideally.
  Hourly reports to the owner. Short screens are not final (memory short-screens-not-final; RUNS.md "Second chance").
- Best brainVSS so far: v7c-k12 = s1-k3-both (e5-k2 + epoch 3 with --kind-lex 5 --lex 5) trained to epoch 9 on
  records v6, then 3 epochs on records v7 (the large set distill20s: 782,655 messages, all verified labels + 25% of
  picks; same messages as rVSS d20). Official sample seed 1, free reading, known verdicts only: equal to a label 712,
  accepted 381, rejected 86, not judged 404 -> GOAL at least 68.3% (morning model 60.5%; rVSS 73.8%; spaCy 86.8%).
  Codex hit its usage limit at 00:40 (0 of 400 judged): the not-judged circuits wait for Codex (or a Claude judge if
  the owner chooses). Per corpus the weakest is nvbench (no training text of that kind exists).
- GPU now: chain 11 ($SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain11.sh): v7c-k13, v7c-k14 (one epoch of v7 each, ~95 min), a free
  reading of the official sample after each (line "free reading kNN" in e2/scratch.log), then rVSS on d20 recipe a
  ($SOP_NLU_RUNS/2026-11-30-rvss-d20/train-d20.sh, ~4 h, 45-50 GB memory).
- Also done this night: noise of a from-scratch pair is ~100 messages (e5-k2 981 vs seed 2 883); spaCy: 4 general
  repairs (docs/results/2026-11-30-spacy-errors; ~87.5% expected; most of the gap is the parser); contractions change
  prepared on branch contractions-expand (owner accepted the defaults; apply now that the labelling ended); station
  model separated (lib/stations.mjs); disk cleaned (141 GB free).
- NEXT: judge the waiting circuits when Codex returns; keep training while the official reading rises; then 1-3
  readings chosen by the text star (E7) on the best model; second-chance runs (dist-stars, general stations) at full
  budget on top of the best; investigate the v7 dev records whose gold key the mask forbids (dev key loss 10,043).

**Running on 2026-11-30 afternoon (pick up here, newest; the noon block below still holds the rules of work):**
- Account changed at ~15:00 (the old one hit its weekly limit); commits now carry the Opus 5.5 trailer. Two agents
  stopped mid-way and were taken over: the station-model door (reviewed, committed) and the word-vector probe
  (finished, committed, strategies/brainvss/dist/README.md).
- The station model is a separate
  shared component (lib/stations.mjs, models/stations/<name>/; default webmeet-2026-11-27 = the old file, identical
  output on 3,000 texts); retrain the station model on all syntax/train/ text, then the readers, THEN the benchmark;
  measure brainVSS without stations; contractions become full words (branch contractions-expand, apply after the
  Codex labelling steps; watch per-zone scores); punctuation is weak evidence (measure readers without commas).
- Key evidence: the word-vector probe (PPMI + SVD vectors from 1.12M messages, 64 dims, 4.4 MB) cuts key errors 60%
  (1,570 -> 624) and close errors 48% against stations alone; random per-word vectors only reach identity (817 vs 832),
  so the gain is similarity between words; vectors alone (873) beat stations alone (1,570).
- Stage s1 (RUNS.md): s1-k3 1,011 every move right; s1-k3-lex5 1,041, key errors 611 -> 521. GPU queue:
  s1-k3-kindlex5 (chain4) -> e7-nost (chain5, from scratch, --no-stations, pair of e5-k2) -> e8-dist (chain6,
  from scratch, --dist-stars $SOP_NLU_LOCAL_DATA/brainvss/dist, pair of e5-k2; queued once its parity test passes).
- Agent a0cbc1bb (CPU): trains station model general-2026-11-30, writes .general station files, brainVSS records
  v6g ($SOP_NLU_LOCAL_DATA/brainvss/e1/v6g, prep snapshot 8cc2b1a), the rVSS retraining recipe, docs/project/station-model.md.
- NEXT: read the three arms; combine the winners (lex5, kind-lex, dist-stars, stations general or none) into one
  base; long training to 8 epochs; free decode on dev; then retrain rVSS with the general stations; then the
  official benchmark for the active readers.

**Running on 2026-11-30 noon (pick up here, newest):**
- Owner's direction: brainVSS must become the reader that clearly beats spaCy and rVSS (it is the one with semantic
  sense); learned per-word evidence is allowed; model under ~50 MB if possible, quality first; step-by-step
  experiments, one difference per run; reply in Romanian, everything on disk in English, every short name explained.
- Rules of work (strategies/brainvss/e1/RUN-PROTOCOL.md): one editor of the E1 code at a time; every run from a code
  snapshot ($SOP_NLU_LOCAL_DATA/brainvss/e1/snap-<hash>) with a manifest and a row in strategies/brainvss/e1/RUNS.md; choices
  on dev, fresh f only at a stage's end; fix reviewer-found defects before experiments; parity test
  (tests/brainvss-e1-parity.test.mjs) after any change to the reader; fresh agents per stage; subagents never push,
  the coordinator pushes both repos after each step; GPU one job at a time via tools/gpu-run.sh; re-arm the
  memory/disk/GPU monitor every 30 min (disk alarm 15 GB, memory 35 GB); kill only exact PIDs; only long-term
  valuable files in git (raw judge packets and provisional pick provenance stay local).
- State of brainVSS E1 (all in strategies/brainvss/e1/: PLATEAU.md, RUNS.md, E1V2.md, SPEED.md, ASTRA-PLATEAU.md;
  plan in strategies/brainvss/PLAN.md "Self-review"; changes against the book in docs/brainvss/book-changes.md):
  records v6 = training and reading agree (0 differences), full move set, reachability 98.9%; valid rules; exact
  1.41x faster training (--fast-real --fast-votes). Two epochs on v6 did not beat the old model (dev grouping 57.4 vs
  58.3; coordinations found 70.8 vs 58.5). The model underfits (train errors = dev errors). Against rVSS under
  teacher forcing on fresh f the largest excess is WORD KEYS (579 vs 270 wrong), then close atoms; in-text close
  timing is level. Negative at equal budget: star read, larger memories, one softmax, head at close, learning rate
  0.001, Astra's absolute-match features, next-word kinds, close-atom inputs. Positive on a frozen probe: the
  identity of the word and of the next word cuts key errors 497 -> 432-446 (flags --lex 5 = table per word, 0.7 MB;
  --look-lex = sixth drawing, 0.08 MB). Kinds are soft (a word spreads over ~38 of 64 kinds, top 0.10; neighbours'
  word stars get almost no weight).
- GPU chain running ($SOP_NLU_LOCAL_DATA/brainvss/e1/e2/chain2.sh, log e2/scratch.log and e2/e5-scratch.log): e5-k2 (from
  scratch, rVSS's learning-rate groups: phase tables 0.02, scalars 0.005; pair of e4-k2 = 905 every move right at 2
  epochs, single lr 0.01) -> e3-looklex and e3-lex5 (470 steps from e2-k5, base e3-base = 1,198 every move right, key
  errors 488) -> e6-k2 (from scratch, 512 word kinds, owner's question whether 64 is too few). Then: take the
  winners, long training to rVSS's budget (8 epochs), free decode on dev, fresh f with the class table against rVSS,
  the official benchmark, and the text star (E7) on the result (strategies/brainvss/e7b/HANDOVER.md).
- Results since the block was written (12:00-13:00): e5-k2 (rVSS's learning-rate groups) 981 every move right vs
  e4-k2 905 at 2 epochs from scratch, fewer errors of every kind (closes -10%, keys -12%): the optimiser setup is now
  the base (TRAIN flags `--lr-phase 0.02 --lr-scalar 0.005 --pct-start 0.05` for the scratch stage; rVSS's later
  stages used 0.005 / 0.002). Lexical screens from e2-k5 (470 steps): key errors 488 -> 476 (--look-lex) and 458
  (--lex 5), every move right inside the noise: candidates, to test from scratch. brainVSS e2-k5 on the official NLU
  sample: GOAL 60.5% (spaCy 86.8, rVSS 73.8); all three readers 91.0% at 1.90 readings, wrong singles 2.5%; 8
  messages right for brainVSS alone; 35 with no usable circuit. NOW on the GPU: e6-k2 (from scratch, 512 word kinds,
  base e5-k2; started 12:56 by e2/chain2.sh, ends ~14:00; result line in $SOP_NLU_LOCAL_DATA/brainvss/e1/e2/scratch.log,
  tables in runs/e6-k2/). NEXT: compare e6-k2 with e5-k2 (981; close 645/387; keys 665); continue the winner one
  epoch per stage with `--lr-phase 0.005 --lr-scalar 0.002` (script pattern: e2/e4-scratch.sh, driver
  rootcause/e2.sh with SNAP and TRAIN_ARGS), teacher-forced dev table after each; test --lex 5 and a sharper kind
  assignment as from-scratch pairs; then free decode, fresh f, the official sample again (decode recipe in
  $SOP_NLU_LOCAL_DATA/official/2026-11-30-official-1/decode.sh).
- Results 13:00-14:00: e6-k2 (512 word kinds) 961 every move right vs e5-k2 981: not adopted, 64 stays (keys 650 vs 665,
  but closes +14%). New flag `--kind-lex N` (commit 72b5584; a learned row of kind scores per word, the owner's
  "index of words and roles"; parity 0 differences) and a fix: `--eval-only` takes the model's shape from its saved
  arguments. Found: the kind temperature beta_k never moves from 30 in any run; every decision reads a word only
  through its soft kind. NOW on the GPU, stage s1 (RUNS.md "Stage s1"): s1-k3 (e5-k2 + one epoch, stage learning rates
  0.005 / 0.002), then s1-k3-lex5, then s1-k3-kindlex5 (chain3.sh, chain4.sh; lines in e2/scratch.log; ~35 min each).
  NEXT: pick the arm(s) that win, continue epoch by epoch to 8, then free decode on dev and the official sample.
  Other work started: READMEs of both repos rewritten as clear maps (which formalizers are active; what the dataset
  holds); hmm-rules is being measured on the official sample (agent); the owner decided contractions are read as
  macros ("can't" = "can not", "it's" = "it is"; possessive 's stays): an agent prepares the cutter, the migration
  tool and a dry run in a worktree, to apply when no labelling job writes (docs/project/later-work.md); punctuation
  is weak evidence: measure each reader with commas removed.
- hmm-rules on the official sample (14:10): GOAL 56.3% (L9 524); spacy+hmm-rules 89.8%, rvss+hmm-rules 78.4%; 15
  messages right for hmm-rules alone. The installed station HMM (learned on WebMeet text only) does not know 10.5% of
  the sample's words; retrained on all of syntax/train/ text (16 min CPU, $SOP_NLU_LOCAL_DATA/hmm-rules/model-syntactic-full/):
  1.1% unknown, L9 599. THIS MATTERS FOR rVSS AND brainVSS: their station inputs come from the same WebMeet-only HMM.
  To do with the next regeneration of training records (together with the contraction change, branch
  contractions-expand, owner accepted the defaults): stations from the retrained HMM, as a separate, paired step.
  Bug noted, not fixed: strategies/hmm-rules/src/habits.mjs:253 reads a plain object by word ("constructor" breaks
  training); fix with an own-key lookup. Agent af5ca015 (CPU): probe of word vectors learned from raw text
  (strategies/brainvss/dist/). Plan of ideas told to the owner: (1) --kind-lex (running), (2) word stars from
  unsupervised vectors, (3) more stations / HMM on general text, (4) long training of the winner, (5) the large set.
- Running agents: only the bulk general labelling supervisor (Codex Sol judging,
  cap 289,700 rows after step 02; all 940k general messages labelled: judged, rule b, or provisional pick).
- Official benchmark now judges linked spans and reads the 5 documents whole (seed 1: no linked span accepted;
  documents 0 of 5; paragraph cases spaCy 19 of 95, rVSS 1 of 95). Astra check of 60 long-text labels: 54 accepted,
  6 corrected ($SOP_NLU_RUNS/2026-11-30-long-texts-astra-check/corrections.jsonl, not published).
- Waiting for the owner: publish Astra's 6 corrections and send the other ~200 held-out long-text rows to Astra?
  If the from-scratch pairs show no gain, a design choice (what the decisions read; brainVSS as a layer of meaning
  over a reader; reading by search with the star choosing).
- Coordinator to-do after the chain: retrain rVSS on the large labelled dataset and measure on NLU; fresh 300 check
  of the remaining provisional picks when the Codex budget ends; variants backfill; 174 hard webmeet messages; label
  cleanup (clock times; labels that break declared constraints, ~1,600 in training; coordinated modifiers).

**Running on 2026-11-29 night (pick up here, newest):**
- Running agents (commit only; the coordinator pushes both repos after each report): (1) bulk general labelling (rule b
  auto-labels + one Codex pass in 50k steps; ModernBERT scoring the new circuits on the GPU; fresh 400 check pending);
  (2) long texts import (100 diverse held out in syntax/eval/nlu/long-texts/, rest to syntax/train/general/long-texts/; Codex labels);
  (3) streaming long-text reading with safe cuts + the concatenation benchmark on the fresh-f sample; (4) brainVSS E7,
  THE PRIORITY (owner's direction: the text's star by soft reading, trained on the star; gap test done: circuit stars
  separate near misses, median gap 0.51; soft reader coded; data and candidate pools being prepared; training waits for
  the GPU). Done today: NLU benchmark (spaCy 86.3%, rVSS 71.5%, r0b 63.4%; two readings 90.0%), E1c, E1d (no net chooser
  gain with held-out rVSS; B2+ModernBERT raise single-reading coverage to 72.8% at 1.59%), documentation (docs/validation,
  docs/brainvss, insights page).
- Rules to keep: explain every short name in parentheses; stay on the owner's direction (E7), Astra advises only; fresh
  agents per task; subagents never push; files under ~40 MB; node --max-old-space-size=24000 for label tools; GPU only
  via tools/gpu-run.sh; re-arm the memory/orphan-GPU monitor every 30 min; kill only exact PIDs of waiter shells.
- Coordinator to-do: variants backfill when no agent writes labels; 174 hard webmeet messages for Opus; the official
  benchmark script (fresh 10% of nlu + concatenated long texts + 100 fixed long texts) after agents 2 and 3 report;
  retrain rVSS (and B1/B2) on the varied data once labelled, then measure on NLU.
- brainVSS E1v2 results (2026-11-30 morning; strategies/brainvss/e1/RUNS.md): records v6 give parity 0 differences
  and reachability 98.9%, but two epochs on v6 do not beat the old model (full dev e2-k6 47.69 exact / 57.35 grouping
  vs e1l-k4 48.30 / 58.33; coordinations found 70.8 vs 58.5); close errors inside the text stay ~830 on dev; key errors
  rise 438 -> 540. Screens from e2-k5 (470 steps): star read (fixed, trained) 1,198 vs base 1,198 every move right;
  lr 0.001: 1,209. Long run stopped. Running: e4, the same architecture from scratch on v6 (the lineage was trained 5
  epochs on mismatched records); Astra review of the plateau (ASTRA-PLATEAU.md). Official benchmark: merged spans and
  whole documents now go to the judge (in progress).
- brainVSS e2-k5 on the official benchmark (seed 1 NLU sample, 1,600; greedy, --valid-rules 1, CPU; 660 new circuits
  judged by Codex Sol): GOAL 60.5% (L9 572, L10 167, L8 229; rejected 597, no circuit 35 = 16 no finished reading + 19
  invalid) vs spaCy 86.8%, rVSS 73.8%; spacy+brainvss 89.4%, rvss+brainvss 77.3%, all three 91.0% (vs spacy+rvss 90.5%);
  only 8 messages right for brainVSS alone; 93 of its 597 rejected circuits equal rVSS's or spaCy's
  (docs/results/2026-11-30-official-1/README.md).
- Disk, second cleanup (2026-11-30 noon): deleted $SOP_NLU_LOCAL_DATA/brainvss/e1/v3/train.npz and v5/train.npz (training
  records of the old versions, 7.6 GB; regenerable with prep.py without flags and with --live --rp --mwire; their
  dev and fresh-f records and all models are kept) and e1/smoke (0.8 GB of old smoke runs). Records v4 and v6 kept.
- Disk (2026-11-30): the machine was at 9.4 GB free (99%). Deleted regenerable intermediates under
  $SOP_NLU_LOCAL_DATA/brainvss/ (21 GB): b3c/groups (span-critic features, parked), b3/leaky (the leaky B3 run), e1/v2 and
  e1/train.npz (records v1 and v2, superseded by v3-v5), e7b/inst-pilot*.npz and e7/inst-r1-train.npz (soft-star
  training instances from the old reader's beams; to be rebuilt on the repaired reader). Models, results, pools,
  verdicts and records v3-v5 kept. Now 31 GB free; watch it: records v6 need ~4 GB, each run ~0.3 GB.
- Re-prioritised brainVSS plan (owner 2026-11-30, strategies/brainvss/PLAN.md "Self-review"): fix by principle
  first (one state description with a standing parity test, full move set, same legality, matched budget = base
  E1v2 on records v6); one experimental module behind a flag (--starread); cheap checks in order: parity,
  reachability, teacher-forced table on dev records, paired dev500 decode, full decode only for a stage's final model.
- Method (owner 2026-11-30): settle brainVSS's architecture with equal-budget screens and learning curves (1/8, 1/4,
  1/2 epoch on a fixed 500-message dev subset) before long training; no training on the new large dataset until the
  architecture is fixed, so that more data does not hide which architecture is right. One softmax (e1one-k3) 46.7 /
  56.65 vs its pair e1l-k3 47.48 / 57.31: dropped. Official benchmark seed 1 (docs/results/2026-11-30-official-1):
  NLU sample spaCy 86.8%, rVSS 73.8%, both 90.5%; joined texts 81.9 / 54.4 / 84.4%; long-text rows 39.9 / 11.4 /
  41.8%, whole long texts 19 / 1 / 19 of 100.
- brainVSS night results (dev split, greedy, exact / grouping / label coordinations found): e1c-s1 42.45 / 51.74 /
  40.4; e1l-s1 (live records, +1 epoch) 46.09 / 55.46 / 56.1; e1l-k3 (+1 more epoch, matched chain) 47.48 / 57.31 /
  57.5; e1rp-k3 (from e1l-s1, records v5 with reopen/point and the message level as a wire, decoded --end-open) 46.3 /
  55.83 / 65.3: coordinations much better, overall grouping 1.5 below its pair e1l-k3. Capacity (gm1024) and
  --relax-head gave nothing; the control (+1 epoch on old records) cut close errors 829 -> 742. Matched chain goes on
  (e1l-k4...); e1one-k3 (one softmax) training. Official benchmark seed 1: dry run done, Codex judging 499 rows.
- Owner 2026-11-30 (keep in view): word categories and the schema should be linked mechanically; the schema will need
  to grow for inputs with more dimensions (formulas, notations, serialised diagrams, code), after the readers work on
  text. Recorded in docs/project/later-work.md with the kinds-vs-schema probe (Opus agent, results pending).
- Night plan 2026-11-30 (owner: make the changes the data supports, pre-approved within the book's spirit; document
  every change vs the book in docs/brainvss/book-changes.md; on failure Fable + Astra review; on gains analyse the
  remaining failures and iterate). Root cause (Astra, Sol, Fable, Opus agree): gate decisions open/close, not bundling.
  Experiments: (1) Fable: one live-state context function for training and reading (gates were trained on final-tree
  members; in-wire coordination 1/153 vs rVSS 73), fine-tune from e1c; then the end-of-message coordination open and
  reopen/point; then matched variants (a) gates with rVSS's view parts, (b) close/open/place in one softmax.
  (2) Opus: larger pair memories G1/G2 (1024/2048 slots) or a linear readout beside them; relax/branch can_close for
  nominals without head. (3) E7b: branched decoding (close atoms, gathers, claims) on fresh f and nlu3k with a Sol
  sample; then the soft star on the repaired reader. Integration: the best of each lands as flags in one E1 reader.
  Dataset: provisional pick labels for every message (readers agree -> agreed circuit; differ -> higher ModernBERT,
  tie spaCy; accepted_by=pick), Codex Sol only judges, lowest score first, cap ~170k rows after step 02.
- brainVSS vs rVSS breakdown (strategies/brainvss/e1/results/rvss-vs-e1c-breakdown.md, fresh f): of the 15-point
  gap at moves level, 10.2 points are the number of wires (E1c too few 13.9% / too many 10.0% vs rVSS 8.0 / 5.7), 3.4
  their boundaries, ~0 wire types, 1.8 keys. Grouping (when to open and close a wire) is where brainVSS loses.
- E7 done (strategies/brainvss/e7/README.md, results/): the text star by soft reading (E1b-cont beam 8, histories
  teacher-forced, star = probability-weighted mix of B0 stars with route-book key superpositions; loss pulls to every
  accepted S*, margin against judged rejections). Unit test exact (cos 1.000 on 1,238 dev circuits without pointers).
  Chooser among near misses works (fresh f, ~39 candidates: exact E7 53.6% vs ModernBERT 30.0%, B2 14.5%); between
  spaCy and rVSS it does not beat always-spaCy (acc 90.3% vs 92.8%; nlu 78.2% vs 85.9%). Beam 4-32 choose alike and the
  forced accepted star would choose right 98%: the limit is the reader's weights (E1's beam holds the accepted circuit
  for only 43% of dev). Margin ranks risk (pool quartiles 32/68/84/93% accepted). Next in the same direction (E7b):
  make the soft reader hold the right circuit: re-read training texts with e7a and train on its own beams, all 37,531
  groups, E1c's stack features; Astra review of E7's failures first.
- Night updates: streaming cuts done (agent 3; docs/results/2026-11-29-longtext-cuts/): cuts are 97-98% safe but find
  only 54-68% of safe positions; with more text in view rVSS merges the next message at 13-18% of junctions; fix =
  train rVSS on joined messages (junctions safe by construction). Bulk general: Codex judge step 01 published (23,103
  judged, 73.1% accepted); fresh check of rule (b) 383/400 = 95.8% (below ~97%), sgd failed (93.3%), its threshold
  raised 0.9 -> 0.995 (17,281 auto-labels taken back to Codex). Second-phase item: clock times ("5 PM", "6:30 am",
  "2 o'clock") get 'PM'/'am'/"o'clock" as head in both readers while Codex wants the hour as head; high-score, so no
  threshold removes them; re-judge auto-labels whose text has a digit followed by a time marker (decide the
  convention once, then relabel; not a word-list rule in the readers).

**Running on 2026-11-29 evening (pick up here, after compaction):**
- Background agents (each commits only; subagents may not push, the coordinator pushes both repos periodically with
  `git push origin main`; replace agents with fresh ones when a task ends instead of resuming them, owner's wish):
  1. Bulk general labelling (~937k messages of syntax/train/general/): rule (b) per-corpus cells auto-label (~98% est.,
     provenance `legacy/annotations-syntax-v1/verified/2026-11-29-bulk-general-NN.jsonl`); Codex one pass in 50k steps (judge
     full mode where spaCy's circuit exists, write-batch where readers have not run); spaCy/rVSS reading on CPU (~20 h);
     a fresh 400-message check once ~30k are auto-labelled; registry files split under ~35 MB. Records:
     docs/results/2026-11-29-bulk-general/, $SOP_NLU_LOCAL_DATA/bulk-general/.
  2. Long texts import: ~4,000 texts of 40-400 words + ~50 documents (oasst, dolly, AMI, wiki, docci...), exactly 100
     very diverse ones held out in syntax/eval/nlu/long-texts/, the rest in syntax/train/general/long-texts/; Codex labels; split only
     where no wire crosses.
  3. NLU benchmark (docs/results/2026-11-29-nlu-benchmark/): spaCy, rVSS a19b, brainVSS r0b (chunked, ≤10 GB per
     process) on all 16,000 nlu messages; Codex Sol judges differing circuits, Astra re-judges 300; two-reading rule.
  4. Streaming long-text reading with safe cuts around rVSS (tests/benchmark/syntax/longtext/): gold-cuts, stream,
     concatenation benchmark on a run's random sample (first on the fresh-f run).
  5. brainVSS E1c done (strategies/brainvss/e1/README.md, results/compare-e1c.md): rank 1 (gates see the holder and
     lookahead) met its criterion, small gain (fresh f exact 51.6% / 53.4% vs control 48.8% / 52.1%); rank 2 (local
     softmax) worse in both forms (22.3% and 35.3% dev exact vs 42.5%); rank 3 (coordination drawing) no change in
     coordination; best e1cc 53.1% / 55.7% exact vs held-out rVSS 67.1% / 72.3%. Astra review of the E1c failures asked.
  6. Documentation gap (docs/): validating circuits section, rVSS, brainVSS, datasets, Codex how-to.
- Waiting for the coordinator: the variants backfill (`node --max-old-space-size=24000
  tests/benchmark/syntax/backfill-variants.mjs`, dry run: 7,861 variants for 6,287 messages) once no agent is writing
  labels; 174 hard webmeet messages without a valid Codex verdict for an Opus judge; the official benchmark script
  (fresh 10% of nlu + concatenated long texts + 100 fixed long texts, GOAL) after agents 3 and 4 report; push both repos
  periodically; re-arm the memory/orphan-GPU monitor every 30 min.
- Webmeet labels: 179,410 of 179,584 validated (judge 97,007, written 31,471, rule B 50,932). nlu: 15,983 Codex labels,
  Astra 300/300. Node tools on the 1.1M-message dataset need --max-old-space-size=24000.

**Running on 2026-11-28 evening (pick up here):**
- Codex (gpt-6.2-sol) on level 3 of the hard half, `docs/results/2026-11-28-hard-half/codex-l3/`. Owner decision: one
  judge, no Opus second layer. Pass 1 `half-a/b.csv` gives verdicts only (cheap filter); pass 2 `full-1a/b.csv`
  (`judge-batch.mjs --mode full --rows 150`) re-judges the rejections and writes a corrected circuit, kept when it passes
  validateSyntax (trial: 150 rows in one call, 46 accepted on second look, 104 corrected, all valid). When pass 1
  ends: run pass 2 on the remaining rejections (rows rejected in pass 1 and absent from full-1*.verdicts), then publish
  the pass-1 acceptances and the pass-2 verdicts with `vibe/publish-opus.mjs --keep-judged --judge gpt-6.2-sol`
  (pass-1 acceptances through `codex/split.mjs`; pass-2 verdicts carry `sop`, so they can be published as packets in the
  same way). Then one Opus spot check of ~200 Codex corrections, to measure whether Codex adds errors.
- Fresh f done: GOAL spaCy 93.1% (webmeet 92.2%, general 95.3%), rVSS a19b 91.5% (webmeet 92.0%, general 90.0%).
  Published (registry `2026-11-28-fresh-f.jsonl`, 1,920 labels) and the judges' corrections with the new
  `publish-corrections.mjs` (143 registry lines, 75 labels for messages with no accepted circuit). `current` = a19b.
  Next for rVSS: the general corpora (10 points behind spaCy there) and webmeet's remaining 8%.
- Verifier (system 1) done (c55185c, `tests/benchmark/syntax/verifier/README.md`): ModernBERT-base cross-encoder, fresh e
  held out: AUC 0.880 (spaCy) / 0.866 (rVSS); alone at the baseline's flag rate it catches 87.2% / 86.1% (baseline
  83.8% / 84.4%). Rule "spaCy and rVSS disagree OR score < 0.5": flags 39.1%, catches 94.0% / 94.3% of the bad circuits.
  Final model trained on everything: `$SOP_NLU_LOCAL_DATA/verifier/models/final/`. Next: use the rule to choose which circuits of
  the next fresh sample go to a judge (judge the rest on a small random share to keep measuring the misses).
- brainVSS (`strategies/brainvss/DESIGN.md`, owner decisions in section 7): B1 (route book, grouping given) beats the
  logistic control by +1.5 to +1.7 points of keys right on fresh f (held out), repeated over seeds; then the quick reader
  r0 (rVSS grouping + B1 keys, an experiment only). B3c, the constellation critic (owner's proposal: P(real) for any
  candidate group, search with backtracking or a chart over spans), built in parallel by a second agent. Note: keys-right
  percentages are not GOAL (share of messages with an accepted circuit); brainVSS has no GOAL number until it writes.
- Calibration done (`docs/results/2026-11-28-calibration/README.md`): the 152,503 unverified webmeet messages are about
  85% right with spaCy's circuit (unlabelled 73.7%, agreement label = spaCy 97.1%). Rule B (spaCy = rVSS, and agreement
  label = spaCy with score >= 0.9, or another agreement label with score >= 0.99) covers 51,231 messages at an estimated
  98.9% (lower bound 98.2%). Running (`docs/results/2026-11-29-codex-remaining/`): Codex on a fresh random 300 of rule B
  (the check before writing those labels) and Codex full mode (verdict + correction, rVSS circuit as alt where it differs)
  on the other 101,118, lowest score first. Nothing published until the owner agrees.
- Results 2026-11-29 morning: brainVSS B2 verifier AUC 0.778 on fresh-f judged circuits (ModernBERT holdout 0.829, mean of
  both 0.856), 10-20x faster than ModernBERT on CPU, but a poor chooser among close candidates (B3r: 14.7% exact). B3c v2
  (structured hinge, K-best chart, judged labels x3) 36.5% exact grouping vs rVSS 84.4% and spaCy 83.4%: parked until a
  typed span critic with kinds for every message is worth building. B3r oracle on fresh f: the label is spaCy's or
  a19b's circuit for 96.7% of messages (spaCy alone 80.7%, a19b 81.0%, top-3 97.1%, top-10 97.5%; a19b saw these texts):
  two readings when spaCy and rVSS disagree is the shortest route to the owner's top-3 criterion; to confirm on a sample
  rVSS never saw. Label-convention drift found by B3c: one group over a whole multi-sentence message in 37.3% of
  agreement labels and 26.0% of judged training labels, but 6.3% of fresh-f judged labels.
- B3r done (`strategies/brainvss/b3r/README.md`, 0413103): among ~10 close candidates no verifier chooses well (ModernBERT
  29.5%, B2 14.7%, their mean 31.3%); between spaCy and a19b only, the mean of ModernBERT and B2 is right 84.6% (spaCy
  80.7%, a19b 81.3%); a reranker with the readers' evidence 82.9%; its selective rule's thresholds do not transfer from
  fresh e to fresh f (single readings wrong 1.5% -> 4.4%). The simplest rule is the best so far: one reading when spaCy
  and rVSS write the same core, both otherwise: fresh f webmeet 96.2% (single readings wrong 1.5%, 1.36 readings),
  general 96.6% (2.4%, 1.27). Caveat: a19b trained on every dataset text (dev-B and dev-G too: no held-out text exists
  for it); the honest number needs an rVSS trained without the sample (B3's control on d19nf, asked).
- Honest held-out check (2026-11-29 morning): an a19b-like rVSS trained 2 epochs from scratch without the fresh-f texts
  writes the label for 65.7% of fresh f (a19b, which saw them: 81%); the two-reading rule with it gives 88.2% (single
  readings wrong 3.9%, 1.39 readings), not 96%. So rVSS's fresh-sample numbers are inflated by memorisation (it trains
  on every dataset text); a longer held-out training is running to find the real figure. The measurement protocol for
  learned readers must hold the fresh sample out of training (decision to put to the owner). B3 (vote decides the
  receiver): after a leak fix, seed 1 is level with its control; stop rule fails so far. Beacon as a confidence signal:
  no gain (AUC 0.778 -> 0.781).
- Owner decisions 2026-11-29 (midday): Codex limit reset by the owner; use Codex confidently and as much as useful (it
  resets every 3 days). (1) A held-out `syntax/eval/nlu/` folder in webmeet-dataset beside `syntax/train/` and `legacy/`: permissive
  public NLU messages formalized by Codex only (no spaCy, no rVSS), never trained on (candidates being researched:
  `webmeet-dataset/tools/nlu-candidates.md`). (2) More varied training data: everything else permissive goes to
  `syntax/train/general/`, labelled fast (spaCy and rVSS, then judges). (3) Codex resumed now on the remaining 59,621.
  (4) Re-judge the old agreement labels so the syntactic dataset is as correct as possible; 2-3 acceptable readings per
  message are allowed (already decided). L0-L10 tables for spaCy, a19b, held-out rVSS and brainVSS r0 on fresh f being
  made (`docs/results/2026-11-29-fresh-f-four-readers/`). Registry today: 72,378 judged messages, accepted cores per
  message 0:695, 1:65,771, 2:4,702, 3:711, 4+:499.
- Owner decision 2026-11-29 (late): bulk general labelling by the fastest, cheapest path, accepting noise to be cleaned
  in a second phase; target "Codex Sol level, no syntax errors". On the new corpora no rule reached 98% (agree 49.6%;
  agree and score >= 0.99 about 95%): per-corpus top cells auto-labelled (~149k, est. 97.1%), the rest by one Codex pass
  (judge full mode where spaCy's circuit exists, write-batch where the readers have not run yet), up to 10 Codex
  processes, 50k steps.
- Owner decision 2026-11-29 (evening): keep all ~870,000 new general messages (no criterion to drop some); label them
  mostly with the current readers (spaCy and rVSS agree + verifier score, calibrated on these corpora with ~1,500 Codex
  verdicts), Codex only where there is justified doubt; train the readers on many cases for a strong validation. The
  CSV standard may carry one or more SOP columns (acceptable variants); today one `sop` column plus accepted
  alternatives in the registry; extra columns (sop2, sop3) need every tool that rewrites CSVs to keep them: planned.
  nlu/: 15,983 Codex labels; an independent gpt-6.2-astra check of 300 random ones accepted all 300.
- Done 2026-11-30 (bulk labelling of syntax/train/general, docs/results/2026-11-29-bulk-general/): all 937,166 unlabelled
  general messages read by spaCy and rVSS a19b and scored by ModernBERT. Calibration on these corpora (1,587 Codex
  verdicts) shows agreement is weaker than on webmeet (49.6% agree; agree 91.6%, differ 67.0% acceptable). Rule b (the
  agreeing cells per corpus, sgd raised to 0.995 after a fresh check of 400: 95.8%) labelled 87,422 messages. Codex
  (Sol, full mode, lowest score first, ~289,700 rows plus steps 01-02) judged 364,101 of them: 241,097 accepted,
  123,004 corrected. 41,331 more were written by Codex. The other 444,312 carry provisional picks (accepted_by pick,
  ~88% acceptable) for a later Codex window. Second-phase cleaning: the clock-time head convention ('5 PM': both
  readers make 'PM' the head, the judge's rules make the hour the head).
- Done 2026-11-29 (owner decision D15, docs/project/decisions.md): variants in the syntactic CSVs. Optional columns
  `sop2,source2,accepted_by2,sop3,source3,accepted_by3` (up to 3 per row, `sop` primary, the six columns only in files
  that need them); `labels.variants(text)`; L9 = equal to any variant before the run, L10 = judged acceptable and
  different from every variant, published as a further variant (a judged label is no longer replaced; an agreement
  label is, and stays as a variant). `writeLabels`, `round.mjs`, the three publishers and `spelling/apply.mjs` keep
  the columns. `backfill-variants.mjs --dry` on the registry: 6,287 messages would get 7,861 variants (4,713 one,
  1,574 two; 4,990 judge-accepted, 519 judge-written, 2,352 agreement; 900 more candidates left out for room; 1,106
  files). The real backfill is the coordinator's step, when no other session writes labels.
- Judged two-reading rule with the held-out rVSS (fresh f, GOAL = judge-accepted, docs/results/2026-11-29-fresh-f-four-readers):
  one reading when spaCy and the held-out rVSS write the same core, both otherwise: webmeet an acceptable circuit among
  the readings for 96.3% of messages, single readings acceptable 99.4% (1,157 messages), 1.39 readings; general 96.7%,
  single readings acceptable 98.0% (495), 1.29 readings. On disagreements spaCy is acceptable 81.0% / 88.8%, rVSS
  66.5% / 64.4%. This is the honest version of the rule (rVSS never saw these texts) on the judged endpoint Astra asked
  for. Astra's review of the failed brainVSS experiments: strategies/brainvss/ASTRA-REVIEW.md (retry B3r on clean texts
  and judged outcomes, retry r0 with joint legal key assignment, diagnose B3c's convention problem before another chart
  run, accept B3's failure, park the beacon as a confidence feature).
- Owner decisions 2026-11-29 (afternoon): rVSS stays without any neural model for now; train it on more and more varied
  data. Backup idea only (do not spend time on it now): a reader on a small pretrained encoder. brainVSS plan in
  `strategies/brainvss/PLAN.md` (works: B0, B1, B2; not tried yet: the book's own reader with gates, held-aside stars
  and beacons; E1 coded by Codex gpt-6.2-astra, verified and trained by the coordinator). Import the parts of the
  already-used corpora that were left out (the cheap Codex labelling makes it worth it).
- Held-out rVSS curve (a19b recipe on d19nf, 8 epochs, fresh f never seen): rVSS-alone exact flattens from epoch 4 at
  about 67.5% webmeet / 72% general (a19b on seen texts: 81.4% / 79.9%); the two-reading rule about 87.4% / 92.3%
  (a19b 96.2% / 96.6%), single readings wrong 4-5%. More epochs of the same recipe do not close the gap: about 9 points
  (webmeet) and 4 (general) of a19b's figures come from having trained on the texts. These are exact-match numbers; the
  held-out rVSS's GOAL (judge-accepted, which also counts acceptable non-label circuits) is not measured yet.
  Circuits: $SOP_NLU_LOCAL_DATA/brainvss/b3/rvss-nf.jsonl (epoch 8).
- Codex hit its usage limit on 2026-11-29 at about 07:00 ("try again at Dec 2nd, 2026 9:21 AM"): 41,497 of the
  101,118 remaining messages judged (27,542 accepted, 13,955 corrected), verdicts in
  `$SOP_NLU_RUNS/2026-11-29-codex-remaining/part-?.verdicts.jsonl`, not published. Rerunning the same part-??.csv files
  with `--out part-?.verdicts.jsonl` skips the judged rows. My cost estimate (13-14% of the subscription) was wrong:
  the limit is a usage window, not the overall share.
- Owner decision 2026-11-29: readers may return 2-3 circuits when a message is ambiguous (natural language is); a
  message counts as read when one of them is the annotated circuit; asking the user or another heuristic is better than
  being confidently wrong. To do: the strategy contract (today one circuit per message, ambiguity only as
  `attachment=ambiguous`) becomes 1-3 circuits ordered by preference, each with a confidence, plus "ask"; the table
  reports GOAL at top-1 and at top-3, the mean number of readings and the ask rate; judges grade every returned circuit
  and mark messages that are really ambiguous, so extra readings cannot hide confident errors. brainVSS B3r (few
  candidates chosen by verification) is the first place to measure it (oracle@2, oracle@3, a selective rule).
- Overnight 2026-11-28/29 (owner asleep): calibration of the ModernBERT verifier against ~3,000 Codex verdicts on the
  unverified webmeet messages (`docs/results/2026-11-28-calibration/`, no labels written: decide with the owner);
  brainVSS B1 report, r0, B3c. At most 4 CPU processes in total, one GPU job at a time.

1. Conversion rounds for the messages that stay open: one judge reads one circuit per message (the one most
   strategies wrote), a fixer writes it when rejected.
2. Retrain DistilBERT on the grown labels (benchmark held out) and measure.

## Ideas not yet tried (with the reason to expect a gain)

- **Retrain DistilBERT after each large batch of labels**, always holding out the benchmark messages.
- **A fresh benchmark sample** once the labels have grown, since the current sample's messages now have
  labels and are held out of every training.

## Open points for the owner

- The 20 agreement lines kept in the registry (a second agreed circuit for the same message, recorded nowhere
  else): keep, judge, or delete.
- A conversion round fills only empty cells; a benchmark publication replaces labels (owner's rule). Should
  rounds replace labels too?

## Plan: long texts (owner, 2026-11-28; after the current work, not urgent)

Goal: see how spaCy and rvss handle simple texts of thousands of words, not only short messages. Start small.

| Step | Details |
| --- | --- |
| 1. Sources | **What** A `vibe` scout (Mistral Large, web search) finds simple English long texts with a licence that allows reuse: Simple English Wikipedia articles (CC-BY-SA), public-domain children's stories and instructions (Project Gutenberg), other CC0/CC-BY corpora; licence and attribution recorded per text. Plus about 10 texts generated by `vibe` in our domains (a how-to, meeting notes, a short report, a story, a scene description), spelled correctly.<br>**Done when** 20–30 texts of 1,000–3,000 words, in `webmeet-dataset/syntax/train/general/long-texts/` with `SOURCE.md` |
| 2. Unit of analysis | **What** Run each text two ways: whole text as one input (stresses where wires open and close, and ties across sentences and paragraphs), and paragraph by paragraph (the baseline).<br>**Done when** both runs written, with timings |
| 3. Run | **What** spaCy and rvss on both units, CPU only, one process per text; measure validity, time and memory per text, and how the circuit grows with length.<br>**Done when** a table per text and strategy |
| 4. Judge | **What** Opus judges in windows of a few sentences with the surrounding paragraph as context (a 3,000-word circuit cannot be judged in one read); the L6 rule applies across sentences: parts the local meaning relates must be tied.<br>**Done when** judged windows, levels table |
| 5. Analyse | **What** Which faults come only with length: ties across sentences and paragraphs, lists over many lines, dialogue and quotes, headings and bullets, very long sentences. Whether the schema needs a top level for the text (paragraph / discourse wires) or the existing ties suffice.<br>**Done when** a short report and a wiki page under docs/ |
| 6. Decide | **What** With the owner: whether long texts join the training of rvss and the 1% benchmark, and at which unit.<br>**Done when** decision recorded here |

Constraints: spelling is a separate step (texts spelled correctly); messages found by text; every GPU job through `tools/gpu-run.sh`.

Status (2026-11-30): step 1 done at a larger scale (owner, 2026-11-29: a few thousand longer texts). 6,101 training rows in
`webmeet-dataset/syntax/train/general/long-texts/` (3,705 paragraphs of 40-400 words, 41 documents of 1,000-3,000 words)
and exactly 100 held-out texts in `syntax/eval/nlu/long-texts/` (95 paragraphs, 5 documents; fixed benchmark part, chosen by a
diversity criterion stated in advance), from oasst2, Dolly, AMI, DOCCI, Wikipedia, Simple Wikipedia, Wikinews,
Wikibooks and Gutenberg. Codex circuits for 99.4% (texts over 250 words cut where no wire crosses: `long-cuts.py`,
`long-label.mjs`); judged: held out 230/258 accepted, training sample 246/289. Validity hardly falls with length; the
main rejection is a coordination of two modifiers of one noun. Next: steps 2-5 (spaCy and rVSS on these texts).

Whole books (owner, 2026-11-29): the readers must be able to formalize whole documents and books, solidly. Streaming
reading with safe cuts (a cut where the reader's stack is empty, nothing held aside, no beacon waiting, a confident close
agreed by the whole beam, and a lookahead that sees no reopen/point/gather across it; the atlas of the previous part kept
as read-only context; cross-cut references as optional ties) is being built around rVSS
(`tests/benchmark/syntax/longtext/`); brainVSS needs reopen, point and the atlas first.

Official benchmark (owner decision, 2026-11-29): NLU (`webmeet-dataset/syntax/eval/nlu/`, never trained on) becomes the official
benchmark for every formalization strategy, and the 98% target moves to it (no longer webmeet). Each run: a fresh random
10% of nlu's messages (new seed) for short messages; 10% of those joined into long texts (about 8 texts of 20 messages)
for the cutting/stability test; and a fixed set of 100 very diverse real long texts held out in syntax/eval/nlu/long-texts/ (the
other long texts go to syntax/train/ for training). Scored by GOAL (judge-accepted; a plausible different circuit is L10 and
is added as a variant), since nlu's labels are Codex's alone. Webmeet coverage is not required as long as nlu is diverse
(it already has calendar, drawing/image editing and chart requests; document editing is the gap).

Long-text benchmark by concatenation (owner, 2026-11-29): every benchmark run also takes its fresh random 1% sample,
joins its messages into long texts (e.g. 40-60 messages each, in random order), reads each long text with the streaming
reader and checks that the result equals the concatenation of the circuits the same reader writes for the messages one
by one (and, separately, the concatenation of their labels). This tests cutting and stability on long inputs without
adding long sets to the datasets or the benchmark. Known limits: joined messages have no cross-sentence ties (pronouns,
ellipsis, lists over lines), so real long texts are still needed to test discourse-level structure; at a junction of two
messages a merged reading can be genuinely plausible (no final mark: "open the file" + "report it"), so junction merges
are counted apart, and messages are joined with a sentence boundary (a final mark or a line break) when they lack one.

Splitting long texts (owner, 2026-11-29): very long texts are formalized in parts, never cut arbitrarily: cut only where
no wire crosses (a top-level boundary found from the reader's own structure, punctuation only as evidence); the parts'
circuits are concatenated in text order with wire ids renamed (wire order is kept and matters); ties across a cut are
recommended, not required, and a later pass reads neighbouring parts together to add them. Same idea as B0's blocks
and the book's "structures of states".

Streaming with safe cuts, first measures (2026-11-29, `docs/results/2026-11-29-longtext-cuts/`): a wrapper around the
rVSS pilot (no change to rVSS) cuts where its state is back to the message level, all beam hypotheses agree and a
lookahead of k words sees no reopen / point / gather back. Test half of joined labelled messages: 97.0% of the cuts
safe (98.7% against rVSS's own per-message circuits), 54% of the safe positions found, 51% of the junctions; whole
text read without cuts slows from 10 to 181 ms per word (102 to 2,599 words). The weak part is not cutting but
streaming itself: with more text in view the pilot joins the next message into its structure (15-18% of junctions),
so messages equal to their label drop from 58.6% (read one by one) to 41.0%; reading each part again alone gives back
98% equality for messages cut on both sides. Next: teach the pilot sentence ends with text after them (train on
joined messages; their junctions are safe by construction), then real long texts; agreement among the hypotheses
within 3 nats of the best adds 14-21 points of recall at the same safety.

## Idea: compare text and circuit in one space (owner, 2026-11-28)

The book's first intuition for rVSS: the circuit is a path through the stars of the syntactic legend that ends at the
same point in space as the text. The current rVSS learns the moves of that path from the labels (imitation); the
"same point" is not its training target (path drawing, `--path`, brought nothing measurable). Two uses of the idea:
1. **Verifier.** A text encoder learns to predict the VSA vector of the correct circuit (the circuit vector is fixed and
   compositional: role bound to filler, one vector per wire, so the comparison can be done wire by wire and names the
   faulty wire). The distance is the error score. Same family as JEPA (predict the target's representation, compare in
   space), but with the circuit side fixed and decodable instead of learned. Compare with the ModernBERT cross-encoder
   verifier (`tests/benchmark/syntax/verifier/`) on fresh e.
2. **A strategy of its own, `strategies/jepa/`, beside spaCy and rVSS** (owner, 2026-11-28: a candidate strategy, not only a
   verifier). It writes a circuit by choosing: candidates from spaCy, the rVSS beam and small local edits of them; the
   one whose vector is closest to the vector predicted from the text wins (scoring by energy). Two variants, measured on
   the same fresh samples as the other strategies: (a) JEPA proper, both sides learned (a text encoder and a circuit
   encoder, trained so that a text and its correct circuit land close, wrong circuits far); (b) the circuit side fixed by
   VSA binding (decodable, wire by wire). It can beat both writers where they disagree, and needs no decoder of its own.
   Order: after the ModernBERT verifier gives the reference numbers; the verifier's data and measurement are reused.

## Semantic-goal: unresolved things (2026-12-07 night, done)

Owner: what the analysis cannot decide is marked explicitly as a query wire with criteria (number, animacy, gender, the
noun, what is said of it), resolved later from context, then a knowledge base. Done: rules, checker, judge rules, eval
labels converted (tools/convert-unresolved.mjs), "be" as verb, the reply as concept="reply", "how much" as
concept="amount". Measured in docs/semantic-goal/README.md. Next: infer the dimension of "how much" from the context
(units of the text's own amounts); "everything", "something", "nothing" with no noun (still fragments, `quantity=all`
alone); the implicit-argument head of syntacticSegmenter needs labels that carry `inferred`.

- 2026-12-08: the 37 eval circuits removed after a Qwen rejection of their unresolved-things conversion were rewritten by Claude Opus 5.5 in the current form and put back into `accepted_goals` (Qwen agreed on 24, rejected 12 whose rewrites were kept after review against form.md, gave no full verdict on 1); 33 Qwen-accepted conversions with clear errors fixed; `tools/convert-unresolved.mjs` now queues rejected conversions for a stronger rewrite and never removes them.

## Semantic-goal rows by asking (owner idea, 2026-12-08)

Built, offline only (Qwen busy): the goal rules read syntax-train lines from their judged circuits; the local Qwen answers
a few one-line questions per line (pronoun, doer, object, vague thing; twice, things in two orders), the answers fill
the rules' circuits, only touched wires are judged (docs/semantic-goal/train-ask.md). 214,384 candidate lines. Next:
submit `workflows/scripts/semantic-train-ask-loop.sh` when Qwen is back, then measure the agreement rate of the two
orders and the judge's acceptance on the first real batch before the loop runs long.
Refocused the same day (owner): only questions the text itself can answer (a thing of the right number near the
pronoun, a named doer), the rules' links checked only when uncertain (disagreements reported apart: the rules were
wrong), lines scored by these signals, long texts first, short lines at most 15% of a batch: 159,630 candidates, 38,187
long (5,797 high band).

- 2026-12-08: fresh semantic-goal evaluation pool (owner): the audit of the old pool found 290 of its 1,780 rows sharing a conversation with training data, 232 the same text or a near copy of a training text, and the pool used to choose models and rule fixes; `webmeet-dataset/semantic-goal/eval/fresh/` (3,000 never-seen real turns: WildChat-4.8M 2025, Arena 140k prompts, HH-RLHF test files; deduplicated against about 104 million strings of our data) is now the default pool of `run-official.mjs` (`--pool old` for comparisons); the 760 validated old eval rows moved to `semantic-goal/train/`, their 643 real turns left the syntax benchmark pool for `syntax/train/general/real-turns-from-eval/` (2,103 pieces) by `tools/eval-to-train.mjs`. Open for the owner: the official run folders still hold these texts out of the training builders (releasing them ends v3 as a held-out measure). docs/semantic-goal/README.md, "Fresh evaluation pool". Next: run `run-official.mjs all --max-usd 0` on the fresh pool when Qwen is back.
- 2026-12-08: segmenter hint heads h4 retrained on the night's semantic-goal training data (both loops stopped at a batch boundary, then resubmitted): better than h3 on held-out pieces (act 75.2% vs 73.6%, rarer types 47% vs 39%), but on the official rows of seeds 899961526 and 263853893 the rules alone still win (wires 80.7% / 80.0%, goals 57.3% / 56.6%, pronouns 55.0% / 54.3%; each part alone also below). Hints stay off; next try only with a turn-level reference signal or fitted thresholds. [Results](../results/2026-12-08-segmenter-hints-h4/README.md)
- 2026-12-08: the moved texts are released for training (owner): `lib/dataset-paths.mjs` `releasedTexts`/`releasedBy`/`releasedNorms`, applied by heldOutTexts, the segmenter's loadExcluded and hint data, the cutter's eval texts and pools, the rVSS record filter (752 of 760 semantic-goal rows and 1,987 of 2,103 syntax pieces usable; the 957 real turns and the fresh pool stay held out); official v3 and the two past v4 runs marked as no longer held-out for models trained after 2026-12-08. The cutter's eval texts no longer drop every string starting with "@" (only circuit lines).
- 2026-12-09: fixed semantic-goal gold set (review 4.1/4.2): 300 fresh turns (150 short, 75 long, 75 with context) moved to `webmeet-dataset/semantic-goal/eval/gold/` (out of the 10% draws), 1,040 goals from two writers (writer, writer-strong) + the rules, adjudicated by judge-strong (Kimi capped: answered by Gemini/SWE-2/Flash; DeepSeek answers discarded) and read by hand by Claude where unsure or unjudged (683 goals); owner review 57 turns (29 unsure + random 10%). `tests/benchmark/semantic-goal/gold-metrics.mjs` scores any rules change without an LLM in ~40 s. Baseline rules `1e4cb7f`: goal segmentation F1 47.4, act type 83.6%, frame role F1 57.8, linking-word roles 49.7%, references 51.5%, exact goals 7.0%. Next: oracle substitution per sub-task (review section 5) on the gold. [Results](../results/2026-12-08-gold-set/README.md)
- 2026-12-08: the human annotations of the downloaded corpora are now a dataset layer, `webmeet-dataset/corpus-annotations/` (SMCalFlow, TreeDST, MultiWOZ 2.1, SGD, Taskmaster, TOPv2, the 2019 multilingual set, PRESTO, CLINC150, NLU++, SNIPS, and the coreference corpora GUM, LitBank, GAP, WinoGrande): 1,070,647 training rows with goal types, role spans and references mapped by data tables, 43,527 held-out test rows. Next: plan the hint-head training on it (act, role, reference) after the learning curve and the candidate ranker report.
- 2026-12-08: learning curve of the hint heads (h4 data, 12.5-100%, 2 seeds) and a first pronoun candidate ranker: the rarer act types are limited by data (+6.8 points per doubling, 48% at 11,457 pieces, not flattening); info/query/task (+0.7 at the last doubling), reference (+2 per doubling, inside noise) and person (95.4%, near a per-word lookup) flatten; two own layers give act +1.2, ref +2.4 (use at the next retrain). A ranker at the rules' pronoun decisions (1,751 decisions with Qwen's agreed answer, CPU) does not beat the rules (52-53% vs 54.4%; +0.4 as a cautious override); 18% of these decisions have the right antecedent removed by a hard filter (he/she keep only person-signed candidates: actress, lady; number; possessives and the subject of their own clause): fix those filters first. [Results](../results/2026-12-08-learning-curve-and-ranker/README.md)
- 2026-12-08: segmenter hints h5 (after the h4 diagnosis): act hint limited to constraint/commitment by the lexicon table `en.goal.hint` and never on the only request; "outside" no longer weighs down agreeing same-sentence candidates; +15 "group" weight removed; 33 of 2,172 "outside" labels relabelled (hand check about 70% right); `run-official --no-labels yes` and `compare-variants.mjs` for judging variants alike. Fresh pool seed 560944488 (Qwen judge for all): rules alone 73.3% wires / 45.4% goals / 35.8% pronouns, h4 72.9 / 44.7 / 32.5, h5 72.1 / 44.4 / 33.5; paired 12 against 4 for the rules alone (p 0.08). Old seeds look better for h5 but h5 trained on more than half of their pieces (released texts). Hints stay off; next: DeepSeek or adjudicated judging if hints are tried again (docs/results/2026-12-08-segmenter-hints-h5).
- 2026-12-08: SWE-2 Flash (devin CLI, medium) tried as a semantic-goal judge on 204 audited goals and 103 reference entries, same prompts as DeepSeek: goals precision 72% / recall 89% for "wrong" (DeepSeek 86% / 100% against the DeepSeek-based truth; Flash also caught 9 real errors DeepSeek accepted), references 85% agreement with the labels (DeepSeek 85%), about $1.0 per 1,000 goals (DeepSeek about $3.15), about 3-4 s per goal (slow calls of several minutes). Not a replacement for DeepSeek; useful as a cheap first filter after the lenient Qwen and as an extra check on DeepSeek acceptances; can do the reference-label check. `tests/benchmark/semantic-goal/devin-judge.mjs`. [Results](../results/2026-12-08-swe2-flash-judge/README.md)
- 2026-12-08: pronoun filters as demotions with logged reasons (decide() levels), person/number/apposition/number-word fixes: replay of the 1,751 Qwen-agreed hard decisions 54.4% -> 55.6% (23 fixed, 3 broken), later batches 58.4% -> 58.9%; fresh pool unchanged (goals 45.4/45.3, pronouns 35.8/35.8, 19 goals differ, p = 1); next: a learned person sign of nouns (coreference corpora) and a cataphora rule ([results](../results/2026-12-08-ref-filters/README.md))
- 2026-12-08: hint heads from the human labels of corpus-annotations (160,546 pieces, 16 sources capped, acts tied to the main word by the syntax reading): no variant clearly beats h4 on its held-out pieces (H-mix refs 71.6% vs 70.6%; H-mixall acts 71.2% vs 75.2%), none saved as h6; on the corpora's held-out rows refs 69% vs 52.5%, acts 87% vs 63%. H-mix is the candidate for the rules-level check. Separate noun kind head (person/animal/group/thing, GUM/LitBank/GAP, 0.70 MB, not wired): 83.4% person-vs-not on held-out common nouns; on the hard decisions' gold common nouns 84.4% vs the rules' signs 69.1% ([results](../results/2026-12-08-hints-human-labels/README.md))
- 2026-12-08: noun kind head wired into the pronoun rules (SOP_GOAL_NOUNKIND=on, default off until the loops are at a batch boundary): common nouns only, a person only when the noun read alone ("the <noun>") is one too (in its sentence the head calls nouns near "he"/"she" persons: wired as is, replay 55.6% -> 53.5%); +30 for he/she, -30 for it, the weak "thing of the speaker" sign dropped when the head says thing. Replay A (chosen there) 55.6% -> 57.1% (34 fixed / 7 broken, p = 0.00003), later batches 58.9% -> 59.3% (46 / 30, p = 0.085), fresh pool 9 of 212 pronoun decisions differ, DeepSeek: right 6 -> 9 (0 / 3), $0.027. H-mix reference head hurts (53.2%, and -3.1 points on top). Rules 2 -> ~130 ms a turn on the loaded CPU. Proposal: on by default ([results](../results/2026-12-08-nounkind-in-rules/README.md))
- 2026-12-08: remote judge lanes in pworker (Copilot, Devin Flash, DeepSeek through vibe; free models optional): consensus pool `judge` (Copilot + Devin Flash, DeepSeek decides only the goals they split) on 100 audited goals 78% agreement, recall 100% for "wrong", 12 goals a minute, about $0.18 + 10 Copilot credits per 100 goals (DeepSeek alone 90%, Qwen 60%; the truth leans toward DeepSeek). Devin's full SWE-2 needs a Pro plan; Devin's daily quota ran out mid-run. Routes per purpose in priorities.md can move a purpose to the pool with Qwen as fallback. [Results](../results/2026-12-08-engine-screen/README.md), [pworker](../tools/pworker.md)
- 2026-12-08: implicit-parts head (owner's intuition, measured): per verb the doer and object (a word, user, assistant, outside, none) and an elided-verb flag, labels made by code from accepted train circuits, their repairs and corpus-annotations turns with their syntax readings (label spot check by the judge 77/105; corpus carry-over labels wrong by construction); held-out doer 91%, object 69%. Wired behind SOP_GOAL_IMPLICIT (default off; scope needed|any, same-value guard). On two fresh draws the judge's "missing" complaints on the changed goals fall 40-60% but are replaced by wrong-value complaints; goals accepted 4 -> 8 (needed) and 25 -> 31 (any), rows 5/1 and 8/3, p about 0.22: not significant, stays off. Invented parts rare; the risk is a wrong value. Next: better value choice (higher bar, person sign), relative-clause doer labels, larger judged set. [Results](../results/2026-12-08-implicit-parts-head/README.md)
- 2026-12-08: rules stack (small fixes measured together on 4 fresh draws, only differing goals judged): time/physical class of the noun kind head (corpus-annotations train roles + GUM/LitBank entity types; held-out time 97.6%), discourse phrases as nothing (sequences.sop mark=discourse), implicit head at p>=0.9 with a noun-kind fit (i2 without carry-over labels), "for"+thing purpose only for action words. "for" fix neutral/negative (95 -> 94, rows 13/15): off. Stack without it 35 -> 41 accepted, rows 17/8, p 0.11, same direction on all 4 draws; mostly the time class. Time class + discourse now on by default (+6 ms a turn); implicit stays off (4 rows a draw, doubles reading time). Next: more draws for significance; "for"+thing stays open. [Results](../results/2026-12-08-rules-stack/README.md)
- 2026-12-09: bug batch B2-B16 of the outside review (all verified on 65d6096), each behind a switch (SOP_GOAL_BUGS), minimal-pair tests: shown reply (case 30), counted thing not a time, no assistant rules in force, "be" keeps all things, verb slot of several words, unknown linking words kept, last line, "like" examples, response paragraphs (reader only; no data needs it), decay by turn, "my X" twice, "Anna"/"Anna Smith", program checks per goal + case 30, dotted words. 3 fresh draws 49 -> 61 accepted among differing goals (rows 17/12); 150 shown-reply context rows 52 -> 66 (rows 18/6, p 0.02) after a second B2 version (first took the reply's first thing: 43 -> 26). All on by default except the last-line fix (kept lines were options, not instructions). Open: main thing of a longer reply, "given" in prompts. [Results](../results/2026-12-09-agy-bug-batch/README.md)
- 2026-12-09: linking-role scorer (review step E2): at linking.sop rows with open roles (may=) a small conditional logistic regression (function word, words around it, head word of the phrase, host action, rule facts; 4 MB, 9 µs a decision) chooses among the row's roles instead of the first; trained on 32,760 links-column decisions logged by the rules on training rows. Held-out 66.5% (first) -> 87.1% (by text), 65.3% -> 80.9% (real-text-qa held out). 3 fresh draws, 734 distinct rows: 101 -> 121 accepted among differing goals, rows 32/13, p 0.007; on by default (switch linkscore). Open: 32% of labels are roles the table lacks (on theme, of unit, with property, as standard). [Results](../results/2026-12-09-linking-role-scorer/README.md)
- 2026-12-09: linking-roles table (second step of the scorer): 35 roles the links answers give often (>= 5% of a row's decisions and >= 25 times) added to 17 may= rows of linking.sop as <id>.v2 rows behind switch linkroles ("of" unit, "by" agent, "on"/"with"/"for" theme, "as"/"like" standard, "over" duration, ...); "of" + unit written as form.md ("cake quantity=2 unit=slice"), "through" + instrument keeps relation=through; scorer retrained (m2). Held-out share of all linking decisions right 56.7% -> 71.8% (by text), 52.3% -> 64.6% (real-text-qa); 3 new fresh draws, 733 distinct rows: 60 -> 79 accepted among differing goals, rows 27/12, p 0.024; on by default. Open: sure= rows log no decisions, fixed phrases ("at minimum"). [Results](../results/2026-12-09-linking-roles-table/README.md)
- 2026-12-09: goal segmentation (how many goals a turn holds): dev set of 1,628 judged training rows written by Codex/Qwen (dev-a to build, dev-b to check; `goal-seg-dev.mjs`); 158 of 810 dev-a turns had a wrong goal count: requests/questions merged in one sentence (49), parts of a goal as goals (34), pasted text or options read as statements (15), inline material (15), lost reactions (14), no goal at all (10: "What if …", a linkscore crash), word problems, code by lines. Five switches (group goalseg): pasted material (tight colon, dedent, code by line, closing instruction, comply leads), crash fix, thanks before a request, letter options on by default; fragment goals off. dev-b F1 61.3 -> 62.3 (long 32.2 -> 38.8); gold 47.4 -> 47.6; 3 fresh draws (736 rows, 15 differ) 16 -> 29 accepted among differing goals, rows 8/2 (p 0.11). New `judge-differing.mjs compare --links ignore` (a changed given link made the judge re-judge unchanged goals). Open: coordinated questions under one verb, word problems, head words, long gold turns (count error unchanged). [Results](../results/2026-12-09-goal-segmentation/README.md)
- 2026-12-09: goal segmentation step 2 (several goals in one sentence): the "merged" class is mostly label conventions; real coordinated questions under one verb are few (3 on dev-a). Switches (group goalseg2): segfacts (facts joined by "while"/"whereas", relative clauses after a comma) on by default; segcoord (asked clauses under one verb, one goal each) and segif ("if" + fact before "how many") off. Gold 47.6 unchanged; dev-a 67.2 -> 67.3; 3 new fresh draws: segfacts 2 -> 8 accepted, rows 4/0 (p 0.125); segcoord 1 row worse; segif dev -0.3/-0.5 (labels keep the condition). Open: "while" of time, conventions for "Be X and Y" and word-problem conditions. [Results](../results/2026-12-09-goal-segmentation/README.md)
- 2026-12-09: head words of goals: 272 dev-a pairs with the right count and a different head; biggest classes are labels without a concept on the goal wire (76, against settled case 27) and copula (24), so no rule; then framing verbs (28), "thank" vs "thanks" (17), phrasal verbs with their linking word (20). Switches (group heads): headphrasal and headthanks on (the checker now accepts a head word that is an inflected or derived form of a said word); headwrap ("need to", "wonder if", "I mean") off (dev-b down, act types against form.md). Gold seg F1 47.6 -> 47.9, frame-role F1 58.4 -> 58.7, exact goals 6.9 -> 6.7%; dev-a 67.3 -> 68.4; fresh draws: phrasal rows 2/0, thanks 0/0. Open: correct labels to case 27, decide "look for"-type verbs and framing verbs. [Results](../results/2026-12-09-head-words/README.md)
- 2026-12-09: goals below the flexible level (wrong type, no goal; baseline 133 of 1,024): counted by class (inner thing types 29, statements read as requests 14, questions without "?" read as statements 13, requests typed constraint 8, markers/labels/pasted text as no-goal pieces 43); `goal-seg-dev.mjs types` (type confusion against accepted goals). Ten switches (group types); on by default: typeasks, typething, typewish, typeabsolute, typemarker. dev-b goal type 89.6 -> 91.0%, gold seg F1 47.9 -> 49.2 and type 75.5 -> 79.0%, 3 fresh draws differing goals below flexible 81 -> 25, rows 30/13 (p 0.014). Open: rule-verb requests constraint vs task, "what about" suggestion vs query, known/new thing typing (conventions first). docs/results/2026-12-09-goal-types
- 2026-12-09: learned goal segmentation and type (as the linking-role scorer): step 0, owner conventions suggestion|query, constraint|task, desire|info, profile|info accepted by the judge (rules v2) and counted equal in gold-metrics/goal-seg-dev (dev-b goal type 91.0 -> 94.6%). Then goalscore.mjs: logistic models at the rules' cut/join points and type choices (function words, layout, syntax facts; 1.3 MB), trained on 8,366 judged train rows by decision flips (5,225 seg labels) and paired types (37,631). Held-out seg 46 -> 72%, dev-b seg F1 64.0 -> 64.5, gold 49.2 -> 50.0; but 3 fresh draws judged by judge-devin (551 differing goals): flexible 310 -> 99 accepted, rows 8/93 -- the split model drops reactions and short pieces the labels lack and the judge accepts; type model rows 12/20 (p 0.22). Both switches off. Next: segmentation labels from judge goal verdicts, not label goal counts. [Results](../results/2026-12-09-learned-goal-split-type/README.md)

Up: [Documentation](../README.md) · Next: [Known failures](../../known-failures.md)
