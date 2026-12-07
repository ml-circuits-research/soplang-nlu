# cut-then-read: cut long texts into clause pieces, read the pieces, join in code (2026-12-05)

The method is described in [strategies/cut-then-read/README.md](../../../strategies/cut-then-read/README.md). In short:

1. A cheap model cuts a long text into clause pieces over numbered words. Code checks that every original word is in
   exactly one piece or one linking word (a "joint", such as "that", "if", "to", "and then").
2. For each dependent piece, one closed question asks which word of another piece it attaches to. Two engines
   answer.
3. A short-text reader reads each piece.
4. Code joins the circuits of the pieces. It ties them with relations (marker = the joint) and coordinations, then
   checks the result with `validateSyntax`.

The idea (the owner's): short texts are easy for every reader, and long texts are hard for every reader.

## Short names used below

| Name | What it is |
| --- | --- |
| Gemini | `agy:gemini-4-hydrogen-low`: Gemini 4 Hydrogen, low thinking, through the agy CLI (subscription, no dollars). It writes the cut and the attach answers. |
| DeepSeek | `vibe:deepseek-v4-1-flash-1017`: DeepSeek Flash through Vibe. Second engine: its cut is the fallback, and its attach answers are compared. |
| brainVSS | The installed brainVSS model, c14 (`$SOP_NLU_LOCAL_DATA/brainvss/model/current` → `v14-ka-c14-slim`), on CPU, one reading. |
| qa | qa-formaliser with Gemini, v3 questions (four small questions per text; code assembles the circuit). |
| cut+brainVSS, cut+qa | This method, with brainVSS or qa reading the pieces. |
| max0 | The clause-level cut as the model gave it. |
| max20 | Pieces merged back into the piece they attach to while the result has at most 20 words and no new gap. The reader then reads a tie itself, in context. |
| whole qa | qa-formaliser with Gemini v3 on the whole text (the earlier run, `../2026-12-05-qa-formaliser`). |
| L8, L1-L6 | The judge's grades (`tests/benchmark/syntax/rules.md`). L8 = accepted. L1 = wrong clause. L2 = content held as discourse. L3 = wrong wire or tie. L5 = clause lost. L6 = left untied. |

## Data

The 50 long rows of `../2026-12-05-qa-formaliser/measure.jsonl`: 25 of 21-40 words and 25 of 41+ words. They are
training texts: judged pieces of real WildChat, oasst2 and GSM8K turns from webmeet-dataset `real-segments`. No
evaluation text and no official benchmark text was used. Many 41+ rows are odd: code, tables, formulas, lyrics,
broken paragraphs.

The prompts were tuned on the 20 long rows of `../2026-12-05-qa-formaliser/dev.jsonl` (`dev/`). The measure rows were
run once, after the last prompt change. One code bug was fixed after that run: a coordination with a coordination as
a conjunct (1 text, m89, was invalid); the fix gave the same answers with no new model call. The worked examples are
invented sentences.

## Results: strict judge (Claude)

Method: the same as `../2026-12-05-qa-formaliser/strict-judge/README.md`.

- Circuits are normalised (wire ids renamed `w1`, `w2`, …; empty values dropped; keys in a fixed order), shuffled per
  text and labelled A, B, C, …; the key stayed apart (`strict-judge/key.jsonl`).
- Five circuits per text were judged: the four cut variants, and the whole-text qa circuit as calibration. A circuit
  that two variants share was judged once. That makes 163 distinct circuits.
- Judges: four fresh Claude Opus agents, one per quarter of the packet. They saw only the rules, the strict method
  and their packet; no key and no readings.
- Grades: the rules and grades of `judge-batch.mjs`. The same documented alternative conventions are accepted.

Strict acceptance (L8):

| Reader | 21-40 | 41+ | all 50 |
| --- | ---: | ---: | ---: |
| cut+brainVSS, max0 | 56% | 20% | 38% |
| cut+brainVSS, max20 | 60% | 24% | 42% |
| cut+qa, max0 | 84% | **68%** | **76%** |
| cut+qa, max20 | 80% | **72%** | **76%** |
| whole qa (this judge, calibration) | 88% | 60% | 74% |
| whole qa (earlier strict judge) | 88% | 64% | 76% |
| spaCy, whole text (earlier strict judge) | 60% | 36% | 48% |
| brainVSS c14, whole text (lenient DeepSeek judge only, earlier) | 40% | 4% | 22% |

**Calibration.** On the whole-text qa circuits this judge accepts 37 of 50 and the earlier strict judge accepted 38;
they give the same verdict on 45 of 50. The new numbers can therefore be set next to the earlier ones.

### What the numbers say

- **With qa as piece reader, cutting helps on 41+ and costs a little on 21-40.** On 41+ it goes from 60-64% to
  68-72%. On 21-40 it goes from 88% to 80-84% (one or two texts out of 25). Over all 50 long texts it is a tie (76%
  against 74-76%). The two methods fail on different texts. Per text, cut+qa max20 against whole qa: both accepted
  30, only cut 8, only whole 7, neither 5. At least one of the five circuits is accepted on 47 of 50 texts.
- **With brainVSS as piece reader, cutting helps a lot but is not enough.** brainVSS c14 on whole texts was 40% and 4%
  even by the lenient judge. Cut into pieces it reaches 60% and 24% by the strict judge. Its rejections are mostly
  its own piece readings, not the cut (below). The cut does not turn brainVSS into a 96% reader on long text:
  brainVSS pieces from real long texts are still harder than its training pieces (technical words, odd verbs such as
  "wet", "centered", "procured").
- **max20 against max0**: a small gain for brainVSS (+2 texts), no change for qa (+1 on 41+, −1 on 21-40). Merging
  fixes ties that a clause-level piece read alone gets wrong ("he plans" read as a noun phrase). It brings back some
  long-piece errors.
- All circuits are valid (50/50 for every variant). Exact core match with the labels (weak, see
  `../2026-12-05-qa-formaliser/README.md`): cut+qa max20 10/25 and 5/25, whole qa 9/25 and 3/25, cut+brainVSS max20
  7/25 and 4/25.

### Where it fails: the cut and the join, or the piece reader

Each rejection was classed by hand from the judge's note and the cut (`measure/cuts.jsonl`):

| Rejections | cut+qa max0 (12) | cut+qa max20 (12) | cut+brainVSS max20 (29) |
| --- | ---: | ---: | ---: |
| cut, attachment or join | 9 | 8 | 4 |
| piece reader | 3 | 4 | 25 |

Cut, attachment and join failures (cut+qa):

1. **A quoted passage or a literal that is the object of a verb is left untied.** "translate this: "…"" (m58), "say
   "If you liked …"" (m62), "We claim that … (formula)" (m91). Main pieces and literals get no attach question.
   Rules L6 requires the tie when the passage is the verb's argument. A fix: an attach item for a main piece or
   literal that follows a colon or a verb of saying.
2. **A linking word left at the end of the outer piece instead of being the joint.** "write … on | how child narrator
   …" (m56) and "think about | how easy …" (m86, max0): the preposition before a question-word clause stayed in the
   main piece, and the reader held it as a modifier. A fix: a rule and an example that a preposition before a
   question-word clause is the joint.
3. **A bracketed part that shares a verb.** "(and between North America and Africa, …)" read alone cannot know that it
   shares "would fit", so it gets no `ellipsis` (m87). The join has no way to say that.
4. **Bad cuts of broken text.** "how to ask … if not need to ask …" was cut into "how" | "not" | "need" | … (m88). In
   m97 the item label "(2" ended up in the piece of item 1. In m86 (max20) "think about …" was attached to "needing"
   instead of being the main command.

Piece-reader failures (cut+qa): "not only will their rooms be made" with "not" as negation (m78); the quoted title
"How to profit from affiliate marketing" shredded (m60, same error as whole qa); "Ethereum (ETH)" with "ETH" as head
(m75); "previously" on the wrong clause (m99, same as whole qa); "you" as the subject of "took" (m77); "now" as
discourse (m71).

The cut repairs most of whole qa's long-text errors: "as well as" and "as long as" split (m79, m80), the code block
shredded (m94), "fluently attach it" coordinated inside a "by" relation (m89), the untied item number "6" (m55), and
the merged nominal across a sentence end (m96).

brainVSS piece failures are mostly clauses: a verb read as a noun or a noun as a verb ("Teach", "翻译", "Verse",
"moves", "protagonist"), and passives split ("were procured" with "procured" as a modifier). Nominals are split or
merged around technical words and lists.

### The cut and the attach questions themselves

| Measure (50 texts) | Value |
| --- | --- |
| Gemini's cut passes the code check | 50/50 (DeepSeek 49/50; no fallback needed) |
| Gemini and DeepSeek give the identical cut | 29/50 |
| Pieces (max0 / max20) | 216 / 156, 4.3 / 3.1 per text. Kinds: 106 main, 40 nonfinite, 35 sub, 15 rel, 12 paren, 8 literal |
| Attach items | 120; the same word from both engines on 110; disputed (different wires) 6, marked, not dropped; 2 left after merging |

## Speed and cost

| Step | Calls (measure) | Time |
| --- | --- | --- |
| cut, Gemini | 10 calls, 14k tokens in, 2.4k out per call | about 12 s per call |
| cut, DeepSeek | 12 calls (2 repeated) | about 25 s per call |
| attach, Gemini / DeepSeek | 8 + 8 calls | about 9 s per call |
| brainVSS, CPU | 255 distinct pieces (both variants) | 55 s in all, about 0.2 s per piece |
| qa on the pieces, Gemini | 127 calls (4 questions) | about 4 min with 4 calls at once |

DeepSeek spend: $0.12 on dev and $0.16 on measure ($0.28 in all, estimated from tokens; Vibe reports $0). Gemini:
238 calls on the subscription. The GPU was not used.

## Is it worth it?

- **For qa-formaliser on long text: partly.** Cutting brings 41+ texts from about 62% to about 70% strictly. It
  does not help on 21-40. Most of its remaining errors are in the cut and the join, not in the readers. Three
  rules are clear fixes, each with a closed question or a prompt rule: (1) tie a quoted passage or literal to the
  verb before it; (2) a preposition before a question-word clause is the joint; (3) do not cut inside
  broken or elliptical text. The two methods fail on different texts (8 and 7 texts accepted by only one of them),
  so a judge or an agreement test choosing between the whole-text and the cut circuit could reach about 85-90% on
  long text. This was not measured.
- **For brainVSS: the cut is a large gain (on 41+ from 4% lenient to 24% strict) but brainVSS reading real long-text
  pieces is the limit.** For brainVSS to profit fully, its training needs more pieces like these: clause pieces of
  technical and odd real text, with joints removed. Such pieces can now be produced by the cut.

Limits: one judge pass per circuit (four agents, one quarter each), 50 texts, and the judge for brainVSS whole
texts was the lenient one only. The cut prompts were tuned on 20 dev rows. The failure classes come from my reading
of the notes.

## Files

| File | Contents |
| --- | --- |
| `dev/`, `measure/` | `cuts.jsonl` (both engines' cuts, the chosen cut, the pieces and their texts, both engines' attach answers); `readings-<brainvss|qa>-max<0|20>.jsonl` (the joined circuit, problems, disputed items, merges, each piece's circuit); `run.log`; `cache/ledger.jsonl` (every model call: stage, engine, tokens, seconds; prompts and answers are cached locally and not in git). |
| `strict-judge/` | `build-packet.mjs`, `packet.jsonl` and `packet-1..4.jsonl`, `key.jsonl`, `verdicts-1..4.jsonl` (`n`, `slot`, `grade`, `note`), `score.mjs` (unblinds; `--notes` lists every rejection). |
