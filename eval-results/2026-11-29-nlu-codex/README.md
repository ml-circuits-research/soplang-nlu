# Codex labels for the held-out nlu/ messages (2026-11-29)

This page: how the 16,000 held-out messages of `webmeet-dataset/syntax/eval/nlu/` got their circuits, and the counts. Kind: Reference.

The messages of `nlu/` are never trained on. Their circuits are written by Codex only: no spaCy, no rVSS.

| Step | Command | Result |
| --- | --- | --- |
| Parts | `node tests/benchmark/syntax/codex/nlu-label.mjs prepare <this folder>` | 32 parts of up to 500 messages (`parts/<source>-NN.csv`) |
| Write | `write-batch.mjs <part> --rows 125` (`run-write.sh`, `run-rest.sh`, at most 4 Codex processes) | 15,987 of 16,000 messages with a circuit that passes `validateSyntax(text, sop).valid`, about 98.5% on the first call; 209 calls, mean 194 s |
| Self-check | `nlu-label.mjs judge-parts`, then `judge-batch.mjs <part>.judge.csv --mode full --rows 200` | 15,983 judged: 15,767 accepted (L8), 216 rejected, each with a valid correction; 133 calls, mean 71 s |
| Publish | `nlu-label.mjs publish <this folder>` | 15,983 labels in `nlu/`, `source` and `accepted_by` "codex": the accepted circuit, or the judge's correction |

The model was `gpt-6.2-sol` at medium effort, for both the writer and the judge. `summary.json` has the counts per
source.

Caveat: the self-check is the same model judging its own circuits. Its 98.6% acceptance is not an independent
measure of quality. An independent judge should read a sample before the labels are used as a reference.

Left without a circuit: 17 messages. In 13 of them no answer passed the checker, mostly because of the tokenization of
the source:
- MTOP's "call Josephine 's auntie", written with a space before "'s";
- "PIN>" and "LA>", with a stray ">";
- "m. c.'s" and "B.J.'s".

The other 4 have no verdict.
