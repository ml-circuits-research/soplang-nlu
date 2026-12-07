# Piece labels derived from gold, and brainVSS c17 / c17ns trained with them (2026-12-05)

The question: end to end on long texts (tiny cutter + brainVSS), the largest error left is brainVSS misreading the
pieces: clauses without subject, subordinate clauses without their linking word, imperatives, verbs read as nouns
("Teach", "moves"), split passives ("were procured"). Does brainVSS read the pieces better when it is trained on
pieces cut the same way? The circuits come from labels that already exist; no model writes them.

**Result.**

- **Data.** The tiny cutter cuts the 37,819 judged real-segment rows. For each piece, code cuts the circuit out of the
  row's judged circuit. With the cutter's DeepSeek style token, 84% of the non-literal pieces are derived cleanly. The
  dataset folder `webmeet-dataset/syntax/train/general/real-segments-pieces/` holds 48,306 piece rows.
- **Official benchmark v3 (DeepSeek judge).** Both models trained with the pieces beat c14 on both parts. The first
  model, c17ns, is better than c17. Its pieces were cut by mistake without the style token, which gives coarser cuts.
  c17ns has NLU 91.0% and real pieces 70.6%. c17 has 90.6% and 70.1%. c14 has 90.5% and 69.0%. The coordinator
  installed c17ns. c17 is not installed.
- **End to end on the 50 long rows (strict blind Claude judge).** The tiny cutter it2 (DeepSeek style) cuts, and the
  join puts the pieces back together:

  | Model | max 0 | max 20 |
  | --- | ---: | ---: |
  | c14 | 13/50 (26%) | 14/50 (28%) |
  | c17ns | 14/50 (28%) | **18/50 (36%)** |
  | c17 | 14/50 (28%) | 15/50 (30%) |

  All 300 circuits are valid. The only clear gain is c17ns with merging back to 20 words: +5 texts over c14 at max 0.
  The other differences are 1-2 texts, within the noise of 50 texts. Qwen4's own cut with c14 was 30%, so c17ns with
  max 20 is the first tiny-cutter pipeline above it.
- **Reverse check of the join.** Take the rows whose pieces were all derived. Joining their derived circuits back
  reproduces the whole gold circuit for 64.5% of them with the cutter's attachments, and for 73.0% with attachments
  read off the gold circuit. So even perfect pieces lose about a quarter of the rows in the join. The largest cause is
  a noun phrase cut off its verb: the join has no tie for a subject or complement.

## Short names used below

| Name | What it is |
| --- | --- |
| tiny cutter, it2 | The 5.4 MB clause cutter of `../2026-12-05-tiny-cutter/` (checkpoint `$SOP_NLU_LOCAL_DATA/cutter/ckpt-it2`). |
| style token | The first input unit of the cutter names the writer whose cut it imitates. `--style=deepseek-flash` is how the cutter is measured. With no token, the input is one the cutter never saw in training. |
| joint | The linking words that open a piece and belong to no piece ("that", "if", the "to" of an infinitive, the "and" between two clauses). |
| max 0 / max 20 | The cut as the cutter makes it / with short pieces merged back into the piece they attach to while the result has at most 20 words (cut-then-read `mergePieces`; `e2e.mjs --max=20`). |
| core | What a circuit says with wire names set aside (`coreOf` of `lib/syntax.mjs`). |
| c14 | brainVSS `v14-ka-c14-slim`, installed until 2026-12-05 17:36. |
| c17ns | brainVSS `v16ns-ka-c17ns-slim`: c14 plus one epoch on v15 + 27,804 pieces cut without the style token. Installed by the coordinator at 17:36. |
| c17 | brainVSS `v16-ka-c17-slim`: c14 plus one epoch on v15 + 47,793 pieces cut with the DeepSeek style token. Not installed. |
| L8, L1-L6 | The judge's grades (`tests/benchmark/syntax/rules.md`). L8 = accepted. L1 = wrong clause. L3 = wrong wire or tie. L5 = clause lost. |

## 1. Piece labels derived from the gold circuits

`strategies/cutter/derive-pieces.mjs` cuts every row of `webmeet-dataset/syntax/train/general/real-segments/` that has a
circuit. That is all folders, 37,819 rows, at webmeet-dataset `8c5045a4d`. The cutter runs on CPU: 80 s, about 2 ms
per text. The script then cuts each piece's circuit out of the row's judged circuit. No model writes or judges
anything. The rules (also in the script and in the dataset README):

| Rule | What happens |
| --- | --- |
| A wire whose words all lie in the piece | kept whole |
| A wire with words in the piece and in the joint | its values in the joint are dropped |
| A wire with words in the piece and in another piece, or a value that crosses the edge of the piece | the piece is dropped |
| A wire with no word in the piece | dropped, with the ties to other pieces |
| A relation or coordination without words | kept when what it ties is kept |
| A pointer to a dropped wire | removed (a clause loses a subject outside the piece) |
| A relation with a word in the piece but an end outside; a coordination with a word in the piece and fewer than two conjuncts inside | the piece is dropped |
| A piece with no clause (a noun phrase alone) | its top nominals become complements of a `form=fragment` clause |
| A `nonfinite` piece opened by the joint "to", whose clause has no subject and starts with its verb | `form=imperative`: read alone, "repaint the fence" is a command. The join sets nonfinite back. |
| The result | must pass `validateSyntax` on the piece's reader text (its runs joined); literal pieces and one-piece cuts give no row |

| Measure | DeepSeek style, max 0 | DeepSeek style, max 20 | no style, max 0 | no style, max 20 |
| --- | ---: | ---: | ---: | ---: |
| Rows cut into 2 or more pieces | 19,508 | 9,767 | 14,039 | 8,586 |
| Pieces in those rows | 56,759 | 25,187 | 38,153 | 21,186 |
| literal (no row) | 256 | 256 | 655 | 655 |
| **derived cleanly** (share of non-literal) | **47,237 (83.6%)** | **19,937 (80.0%)** | 27,259 (72.7%) | 14,348 (69.9%) |
| dropped: the cut splits a wire | 4,049 | 1,947 | 5,118 | 2,813 |
| dropped: a relation with a word in the piece ties outside it | 3,284 | 1,731 | 3,109 | 1,771 |
| dropped: a coordination with a word in the piece has its conjuncts outside | 1,013 | 805 | 829 | 710 |
| dropped: a value crosses the edge of the piece | 919 | 510 | 1,183 | 889 |
| derived pieces held as a fragment clause | 2,957 | 1,559 | 2,241 | 1,327 |
| derived "to" nonfinite pieces made imperative | 6,489 | 976 | 2,818 | 753 |

Almost all dropped pieces are cutter errors seen from the gold circuit. Examples: a noun phrase split ("the chefs" |
"have been having to throw away"), a piece ending inside a clause, a preposition cut off its object.

**Reverse check (tests the join code).** For the rows whose pieces were all derived, the derived piece circuits were
joined again with cut-then-read's `join`. The core of the result was compared with the whole gold circuit. Every joined
circuit is valid.

| Attachments used | DeepSeek style, max 0 | DeepSeek style, max 20 | no style, max 0 | no style, max 20 |
| --- | ---: | ---: | ---: | ---: |
| rows with all pieces derived | 13,782 | 6,539 | 8,052 | 4,882 |
| the cutter's own | 8,893 (64.5%) | 3,792 (58.0%) | 4,116 (51.1%) | 2,345 (48.0%) |
| read off the gold circuit | 10,058 (73.0%) | 4,364 (66.7%) | 4,928 (61.2%) | 2,806 (57.5%) |

The misses with gold attachments (DeepSeek style, max 0, 3,724 rows), grouped by the first matching difference:

| Difference | Rows | What happens |
| --- | ---: | --- |
| A subject or complement is lost | 1,667 | The cutter cut a noun phrase off its verb, with no joint ("Harry" \| "participates in the auction"). The join can only add relations and coordinations, so the noun phrase becomes a fragment. Each piece alone is read correctly. |
| A relation starts or ends at another wire | 1,232 | The join starts the relation at the wire that holds the attach word. Gold starts it at another wire of the same clause, or the other way round ("If" from "need" against from "refill"). |
| A coordination differs | 588 | Mostly three or more conjuncts cut across pieces. The join builds one two-conjunct coordination per joint. |
| A form differs | 121 | The join makes a nonfinite piece's top clause nonfinite, and a sub or rel piece's clause declarative. Gold has another form. |
| A literal piece | 106 | The join holds code as one nominal in a fragment. |

So the join itself has two gaps. It cannot tie a jointless piece as a subject or complement. It also cannot spread
one coordination over several pieces. Fixing those is a join task, not a reader task.

## 2. The dataset folder

`webmeet-dataset/syntax/train/general/real-segments-pieces/` (commit `6f59ebf`, 48,306 rows) holds the union of the
DeepSeek-style max 0 and max 20 pieces, one row per piece text (`strategies/cutter/write-pieces.mjs`).
`written_by` = `derived-from-gold`; `accepted_by` = the source row's. Checks by text drop:

- a piece or source row that is an evaluation text or a sentence of one: nlu/, official benchmarks 1-3 with ARC,
  public prompts, locked dev and fresh-f, real-segments dev, and the 140 qa-formaliser measure/dev rows;
- a piece of 5+ words inside one of them (300 source rows and 252 pieces in all);
- 68 pieces that are already real-segment rows;
- 18,248 repeats (3,133 of them had another circuit; the first is kept).

| | Rows |
| --- | ---: |
| All | 48,306 |
| gsm8k / oasst2 / wildchat / qa-pipeline | 11,506 / 4,397 / 32,361 / 42 |
| main / sub / nonfinite / rel / paren | 26,155 / 6,921 / 10,241 / 4,054 / 935 |
| 1-5 / 6-10 / 11-20 / 21-40 / 41+ words | 18,036 / 18,212 / 11,192 / 815 / 51 |

The first version (commit `03279b3d6`, 28,088 rows) was cut without the style token. It was replaced once that was
found; c17ns was trained on it. The 805k syntactic messages were not used. They are mostly short (one piece each),
and the real segments already give 48k pieces.

## 3. Training

Each model was trained on v15's records plus the piece rows, nothing else changed. The build is
`$SOP_NLU_LOCAL_DATA/brainvss/e1/v16/` (`make-labels.sh`, the v12 build stages with K = 2 as for v15, `train.sh`, `run.sh`);
c17ns's build is `v16ns/`. Each ran one epoch from c14 with c9's command, on the GPU through `tools/gpu-run.sh`. The
GPU was free because the Qwen queue had finished and the Qwen server was stopped (`tools/local-llm.sh stop`).

| | c17ns | c17 |
| --- | ---: | ---: |
| Piece rows kept by the v12 selection | 27,804 | 47,793 |
| Real-segment rows after moves and join (v15: 36,786) | 64,407 | 84,340 |
| Copies (K) / share of the fitted messages | 2 / 14% | 2 / 17% |
| Training messages (v15: 872,949) | 928,191 | 968,057 |
| Training time | about 1 h 50 | about 2 h 05 |
| Slim model | 27.8 MB | 28.3 MB |

## 4. Official benchmark v3

The benchmark ran as in `v15/run.sh`: read v3 with the model, pack the new circuits (packets r10 and r11), judge them
with DeepSeek Flash (`judge-batch.mjs --engine vibe`), merge, score. DeepSeek spend: $0.53 + $0.51.

| Measure | c14 | c17ns | c17 |
| --- | ---: | ---: | ---: |
| NLU messages | 90.5% (1,448) | **91.0% (1,456)** | 90.6% (1,449) |
| Real pieces | 69.0% (3,621) | **70.6% (3,707)** | 70.1% (3,680) |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% | 86.8 / 80.3 / 67.4% |
| 21-40 words | 38.7% | 42.0% | 42.1% |
| 41+ words | 14.0% | 14.0% | 11.8% |
| Real turns, every piece accepted | 43.8% | 46.1% | 46.4% |
| Rejected pieces L1 / L3 / L5 | 484 / 904 / 167 | 467 / 849 / 157 | 454 / 854 / 173 |

c17's finer pieces (more 1-5 word pieces and "to" imperatives) help on 1-5 word pieces (+17 against c17ns) and cost on
6-10 words (-37). Overall, the coarser c17ns cut is the better training data here.

## 5. End to end on the 50 long rows

Every variant is run by `strategies/cutter/e2e.mjs` on the 50 long rows of `../2026-12-05-qa-formaliser/measure.jsonl`.
Each uses the tiny cutter it2 with the DeepSeek style token, brainVSS on CPU with one reading (model pinned by path),
and the join. Validity is 50/50 for every variant. Pieces per text: 4.1 at max 0, 3.2 at max 20.

**Strict judge.** Fresh Claude Opus agents judged blind, two per round. They saw only the rules, the strict method and
their packet. The method is that of `../2026-12-05-tiny-cutter/strict-judge`: normalised circuits, shuffled per row,
the key kept apart. A circuit identical to one judged before takes the earlier verdict. Round 5 judged
`build-packet-5.mjs` (c14 max 20, c17ns max 0 and max 20; 64 new circuits, 70 reused). Round 6 judged
`build-packet-6.mjs` (c17 max 0 and max 20; 47 new, 40 reused). c14 at max 0 is round 4's verdict.

| Model | Cut | 21-40 | 41+ | all 50 |
| --- | --- | ---: | ---: | ---: |
| c14 | max 0 (round 4) | 44% | 8% | 26% |
| c14 | max 20 | 48% | 8% | 28% |
| c17ns | max 0 | 44% | 12% | 28% |
| **c17ns** | **max 20** | **60%** | 12% | **36%** |
| c17 | max 0 | 44% | 12% | 28% |
| c17 | max 20 | 48% | 12% | 30% |
| (Qwen4 cut, c14, earlier round) | | 48% | 12% | 30% |

What remains wrong in the rejections (judges' notes):

- **Verb/noun confusions** (L1): "wet" held as a modifier, "centered" written as nonfinite, "Restless", "network
  outages", "western feminists", "The dominion moves" with nouns made verbs.
- **Coordination conjuncts** (L3): list items joined with the wrong partner ("$2.50 and 5 cups", "1.1 rather than a
  strong solution").
- **Code and tables shredded** (41+): SQL identifiers made verbs, numbers split.
- Noun phrases merged or split ("North America" + "Africa", "CRUD Personal").

A plain "max 20" pipeline (merging back) helps every reader by 1-4 texts. It also halves the joins that the join code
gets wrong (section 1).

The no-style cut was also run end to end (`e2e-ns-*`: 3.2 pieces per text at max 0, 2.7 at max 20). Those circuits
were not judged. All are valid, and exact core match with the labels stays at 3-4/25 and 1/25, as for c14.

## Next

1. Use max 20 in the tiny-cutter pipeline (`e2e.mjs --max=20`) with c17ns.
2. Join: tie a jointless piece as the subject or complement of the neighbouring clause, when the attach item points
   to a verb. Let several joints of one list build one coordination. Together these cover about half of the reverse
   misses.
3. Data: derive pieces from the max-20 merged cut only, or from a coarser cut (the no-style cut helped more than the
   finer one). A c17ns second epoch is the usual next step for brainVSS.

## Files

| Path | Contents |
| --- | --- |
| `../../strategies/cutter/derive-pieces.mjs` | cut and derive (`--style`, `--max`); stats, unclean pieces, reverse misses (`DUMP_REVERSE=1`) |
| `../../strategies/cutter/write-pieces.mjs` | the checks by text and the dataset CSVs |
| `e2e-ds-*/` | end-to-end cuts and readings, DeepSeek style (c14 max 20, c17ns and c17 at max 0 and 20) |
| `e2e-ns-*/` | the same without the style token (not judged) |
| `../2026-12-05-tiny-cutter/strict-judge/r5-*`, `r6-*`, `build-packet-5.mjs`, `build-packet-6.mjs`, `score-r.mjs` | the strict judge rounds 5 and 6 |
| `../2026-12-04-official-3/` | readers `brainvss-c17ns.*`, `brainvss-c17.*`, packets r10 and r11, results tables |
| `$SOP_NLU_LOCAL_DATA/cutter/pieces*/` (not in git) | cuts, derived pieces, stats, unclean pieces and reverse misses |
| `$SOP_NLU_LOCAL_DATA/brainvss/e1/v16/`, `v16ns/`, `runs/v16-ka-c17`, `runs/v16ns-ka-c17ns` (not in git) | builds and runs |
