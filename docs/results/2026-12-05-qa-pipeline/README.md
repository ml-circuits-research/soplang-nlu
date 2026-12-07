# qa-formaliser as a label pipeline: pilot on 500 new pieces (2026-12-05)

The question: can the qa-formaliser make many correct, varied syntax labels for brainVSS if we keep only the
circuits the engines agree on? The method is in [strategies/qa-formaliser/README.md](../../../strategies/qa-formaliser/README.md)
(four narrow questions to cheap models; code assembles the circuit). The earlier measure is in
[../2026-12-05-qa-formaliser/README.md](../2026-12-05-qa-formaliser/README.md).

**Short answer.** With three engines, 75% of the pieces got a circuit (11% unanimous, 64% repaired). A strict blind
judge accepted 57 of 60 sampled kept circuits (95%): 30 of 30 unanimous, 27 of 30 repaired. Weighted by how many
of each kind the pilot keeps, the kept set is at about 91-92%, below the 95% target. So only the 57 unanimous rows
went into the dataset. DeepSeek cost about $7.6 for everything here.

## Short names

| Name | Meaning |
| --- | --- |
| Gemini | Gemini 4 Hydrogen low through the agy CLI (`agy:gemini-4-hydrogen-low`); paid by subscription, with a quota |
| DeepSeek | DeepSeek Flash through Mistral Vibe, thinking low (`vibe:deepseek-v4-1-flash-1017`); paid per token |
| Qwen | the local Qwen4-35B-A3B on llama.cpp (`local:qwen4-35b-a3b`), no thinking |
| unit | one item of one answer: a clause, a part with no verb, a word said to the listener, a noun phrase, a group, or the answer for one tie item |
| region | units the engines disagree on, joined when they share a word; the engines' versions of a region are its choices |
| unanimous | every engine gave the same answer on every unit of all four questions, and no code check flagged any answer |
| repaired | at least one region; each was settled by the repair question (at least two engines chose the same letter) |
| dropped | a region with no usable choice, more than 8 regions in one question, no two engines agreeing on a repair, an engine with no answer, or a circuit left with a problem |
| pilot-3 | the run with all three engines |
| pilot-2 | the run with Gemini and DeepSeek only (both must agree on every unit, or on every repair) |
| L8, L3, L5 | the judge's grades (`judge-batch.mjs`): L8 accepts; L3 wrong wire or tie; L5 a clause lost |

## What was built

- `strategies/qa-formaliser/pipeline.mjs`. Every question goes to every engine with the same input. The answers are
  cut into units; the units every engine gave are kept; the rest form regions. One **repair question** per
  question lists only the regions, each with the engines' versions as letters A, B, C and X for "none is right". It
  repeats the question's rules and has a worked example with an invented sentence. Every engine answers it. A
  region is settled when two engines pick the same letter. The settled analysis is the input of the next question.
- **Code checks.** A check removes an engine's choice in a region:
  - "to" written as an auxiliary or as a verb;
  - a quantity phrase "half / twice / three times as many / much" not in one noun phrase;
  - a linking word of several words ("as well as", "such that", "in which", "rather than", "so that", "in order
    to", …) whose words got different answers, or a non-marker answer;
  - a tie answer the assembler cannot use (outside the closed list, no answer).
- **v4 question rules** (`core.mjs`):
  - "to" before a verb is never an auxiliary;
  - item numbers "(1)", "2." are noun phrases tied to their item, never parts of their own or discourse;
  - quantity phrases keep all their words in the noun phrase;
  - linking words of several words get the same marker answer for every word;
  - "as well as" is one conjunction of three words;
  - a part in brackets that explains a noun is tied to that noun.

  Two invented examples were added (`examples.mjs`): "Pack half as many cups as plates, as well as the list in
  which the guests are named." and "Two steps: (1) open the lid. (2) Check the seal."
- `strategies/qa-formaliser/run-pipeline.mjs` runs it and reports kept rates and cost per engine.
- `lib.mjs`: a quota that names its reset time ("Resets in 36m") is waited for, at most twice per run.

## New text

`webmeet-dataset/tools/real-turns/new-sources.mjs` read three new sources, all with licences allowed for this task.
The downloads are kept in `/home/salboaie/work/sopworlds/local-llm/data/qa-pipeline/`, outside the repos. Only JSON
was read; no dataset code was run.

| Source | Licence | What adds variety |
| --- | --- | --- |
| [Anthropic HH-RLHF](https://huggingface.co/datasets/Anthropic/hh-rlhf), helpful-base train, human turns | MIT | spoken, informal dialogue turns |
| [NVIDIA HelpSteer2](https://huggingface.co/datasets/nvidia/HelpSteer2), first user turn of each prompt | CC-BY-4.0 | instructions and tasks, often long and technical |
| [FineWeb-Edu](https://huggingface.co/datasets/HuggingFaceFW/fineweb-edu), sample-10BT, 400 documents | ODC-BY-1.0 | educational and technical prose, citations |

- **Cutting.** Turns and documents were cut with the library cutter (`readerInput(text, {segments: true})`).
- **Screening.** Pieces with links, e-mail addresses or phone numbers were left out, and so were pieces that are
  not English letters.
- **Overlap check.** A piece was dropped when it equals a held-out text, sentence or line (letters and digits,
  case folded) or shares any run of 8 words with one. The held-out texts:
  - webmeet-dataset `nlu/` and all of `syntactic/`;
  - `tests/benchmark/`;
  - `$SOP_NLU_RUNS` official-1, official-2, official-3, public-prompts and real-segments-dev;
  - the v11 brainVSS dev and fresh-f lists.

  3,148 pieces were equal and 792 near copies.
- **Pilot draw.** 500 pieces, a third from each source, by length 75 / 126 / 174 / 125 pieces of 1-10 / 11-20 /
  21-40 / 41+ words, at most 2 pieces per turn (`pilot.jsonl`).

## Kept rates

pilot-3 (three engines):

| Length | Pieces | Unanimous | Repaired | Dropped |
| --- | ---: | ---: | ---: | ---: |
| 1-10 | 75 | 31 (41%) | 42 (56%) | 2 (3%) |
| 11-20 | 126 | 25 (20%) | 88 (70%) | 13 (10%) |
| 21-40 | 174 | 1 (1%) | 144 (83%) | 29 (17%) |
| 41+ | 125 | 0 | 46 (37%) | 79 (63%) |
| all | 500 | 57 (11%) | 320 (64%) | 123 (25%) |

pilot-2 (Gemini and DeepSeek):

| Length | Pieces | Unanimous | Repaired | Dropped |
| --- | ---: | ---: | ---: | ---: |
| 1-10 | 75 | 52 (69%) | 11 (15%) | 12 (16%) |
| 11-20 | 126 | 66 (52%) | 35 (28%) | 25 (20%) |
| 21-40 | 174 | 43 (25%) | 49 (28%) | 82 (47%) |
| 41+ | 125 | 6 (5%) | 26 (21%) | 93 (74%) |
| all | 500 | 167 (33%) | 121 (24%) | 212 (42%) |

- **Why pieces were dropped, pilot-3.**
  - more than 8 regions in the tie question: 72, almost all 41+ words;
  - no two engines agree on a repair: 34;
  - a problem left after assembly: 6;
  - more than 8 regions in another question: 6;
  - a code check removed every engine's choice: 4;
  - an engine gave no answer: 1.
- **pilot-2 drops** are mostly the two engines choosing different letters (176). There, two engines must agree
  on every repair; with three engines, two of three suffice.
- **Qwen often disagrees with the others.** It is the reason unanimity falls from 33% to 11%. Pieces with at least
  one region: clauses 190 (pilot-2: 88), noun phrases 231 (89), groups 143 (70), ties 385 (205).
- **Where pilot-2 was unanimous** (167 pieces):
  - pilot-3 kept 157;
  - 142 of those have the same circuit core;
  - in 15 the repair changed what Gemini and DeepSeek had agreed on (two of three engines chose the other
    version).
- **By source** (pilot-3, kept): FineWeb-Edu 125 of 167, HelpSteer2 129 of 166, HH-RLHF 123 of 167.

## Precision of kept circuits (strict judge)

The method is the one of [../2026-12-05-qa-formaliser/strict-judge/](../2026-12-05-qa-formaliser/strict-judge/README.md):

- the same rules (`tests/benchmark/syntax/rules.md`) and the same grade cut;
- circuits normalised so the style does not show (wire ids renamed, empty values dropped, keys in fixed order);
- a seeded shuffle.

The packet held 60 kept pilot-3 circuits: 30 repaired and 30 unanimous, spread over the length buckets. Only the
circuit and the text were shown; the status stayed in `key-pilot-3.jsonl` until all 60 verdicts were written. The
judge (Claude Opus, this session) read every circuit item by item.

| Kept as | Accepted |
| --- | ---: |
| unanimous | 30 of 30 (100%) |
| repaired | 27 of 30 (90%) |
| all (sample) | **57 of 60 (95.0%)** |

By length: 1-10 21 of 23, 11-20 21 of 22, 21-40 8 of 8, 41+ 7 of 7. By source: FineWeb-Edu 18 of 20, HelpSteer2
21 of 22, HH-RLHF 18 of 18.

The 3 rejections are all repaired circuits:

- "Miami, Nashville, Tenn., Charlotte, N.C., and Indianapolis": the states held as list members, not tied to their
  cities (L3);
- "Urbana, IL: NCTE.": the same pattern (L3);
- "it should be clear, concise, and easily understood by you": the participle "understood" held as a modifier, its
  clause lost (L5).

Three borderline circuits were accepted. A stricter reading would reject them, all repaired:

- a relation written twice, once with "where" and once without a marker;
- the "to" of "ideas on how to remove" started at "have";
- "for … and for …" written as two "for" relations to one coordination.

**Reading the 95%.** The sample is half unanimous, but the pilot keeps 57 unanimous and 320 repaired circuits.
Weighted by those counts, the kept set is at about 0.15 × 100% + 0.85 × 90% ≈ 91-92%, below the 95% target. Long
repaired circuits are also few in the sample (15 of 60 pieces are 21+ words, while 191 of 377 kept are). The owner
asked to wrap up, so there was no fix and second measure. The errors point at two fixes:

- a code check and a question rule for place names with their state or country ("Nashville, Tenn.") as one
  apposition, not list members;
- a participle with its own words after "be" and adjectives as a clause.

**Decision (step 6).** Only the unanimous circuits passed the bar: 30 of 30, though from a small sample. The 57
`unanimous-3` rows were appended to webmeet-dataset `syntax/train/general/real-segments/qa-pipeline/`. The repaired
rows (90%) were not appended. pilot-2's circuits were not judged and not added.

## Cost and time

The two runs share one cache, and pilot-2's tie question ran during pilot-3. So the per-run figures are taken from
the ledger with pilot-2's second part subtracted from pilot-3's window.

| Engine | pilot-2 | pilot-3 (alone) | Notes |
| --- | --- | --- | --- |
| Gemini | 503 calls | 327 calls | subscription; the **quota was reached** after about 325 calls in 15 minutes (reset after about an hour, twice) |
| DeepSeek | 546 calls, about $4.20 | 364 calls, about $3.33 | about 8% of calls fail because the model tries a tool (repeated automatically); in repair questions it often wants to "check the repo" |
| Qwen | — | 551 calls, 3,056 s of call time (about 6 s per piece) | the server was first shared with another agent's job (about 150 s per call); after it was free, the four questions ran at about 5 s per call |

- **Wall time.** pilot-2 took about 18 minutes of work plus a 35-minute wait for the Gemini quota. pilot-3 took
  about 53 minutes of work plus a 27-minute quota wait.
- **DeepSeek in total** (both runs, the smokes and a stopped 90-piece trial): about $7.6, within the $15 limit.
- **Per piece**: about $0.008-0.009 of DeepSeek and about 1.2 Gemini calls (four questions plus repairs).

## Recommendation for ~10,000 pieces

- **Gemini's quota is the bottleneck.** About 325 calls per window means a 10,000-piece run (about 13,000 Gemini
  calls with repairs) would take about 40 windows, roughly 2 days. The owner has since dropped multi-model
  agreement for this reason.
- **Without Gemini**, DeepSeek and Qwen alone work like pilot-2: about 58% kept and an unmeasured precision.
  - Its unanimous class (33% of pieces) is probably close to the three-engine unanimous class: 142 of 157 such
    circuits match.
  - DeepSeek costs about $8 per 1,000 pieces for four questions plus repairs.
  - Qwen costs time only: about 1.5 hours per 1,000 pieces on a free server.
- **Before scaling the repaired class**:
  - add the two fixes above;
  - judge 60 repaired circuits again, weighted to long pieces;
  - keep `repaired` only if it reaches 95%.

  Until then, take only unanimous circuits. They are mostly short (56 of 57 under 21 words). Long pieces almost
  never come out unanimous, so this route adds few long labels.
- **For long pieces**, raise the 8-region cap only together with a measure: 41+ pieces are dropped 63% of the
  time, mostly for too many regions. Or cut long pieces finer before labelling.

## Files

| File | Contents |
| --- | --- |
| `pilot.jsonl` | the 500 pieces: text, source, upstream id, segment, words, bucket, licence |
| `pipeline-pilot-3.jsonl`, `pipeline-pilot-2.jsonl` | per piece: status, why and where dropped, regions per question, circuit |
| `run-pilot-3.log`, `run-pilot-2*.log` | the runs' summaries (pilot-2 stopped once at the Gemini quota and resumed from the cache) |
| `strict-judge/` | `build-packet.mjs`, `packet-pilot-3.jsonl` (blind), `key-pilot-3.jsonl`, `verdicts-pilot-3.jsonl`, `score.mjs` |
| `cache/ledger.jsonl` | every model call: question, engine, tokens, seconds (prompts and answers stay local, not in git) |
