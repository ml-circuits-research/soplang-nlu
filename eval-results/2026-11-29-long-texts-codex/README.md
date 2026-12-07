# Long texts: Codex circuits (2026-11-29)

Circuits for the long texts of `webmeet-dataset/syntax/train/general/long-texts/` (training, 6,101 rows) and
`webmeet-dataset/syntax/eval/nlu/long-texts/` (100 held-out texts, 263 rows), written by Codex (`gpt-6.2-sol`, effort medium).
The import and the rules for cutting long texts are described in the dataset's `syntax/train/general/long-texts/README.md`.

| Path | What |
| --- | --- |
| `pilot/` | 40 training texts of 40 to 400 words (10 per length band), written whole (`whole/`) and cut into parts of about 60 words (`cut/`), and a judge pass on the 20 texts of 150 to 400 words both ways (`judge-*-long.*`). |
| `run-write.sh` | `write-batch.mjs` on every part file of `run/parts/` (held-out files first), at most 4 Codex processes; a usage limit stops it (`run/STOP`). |
| `run/` | `rows.jsonl` (the texts), `cut-points.jsonl` (from `long-cuts.py`), `parts.jsonl` and `parts/*.csv` (`long-label.mjs prepare --max-words 250 --part-words 150 --per 300`), the circuits and logs per part file, `combined.jsonl` (`long-label.mjs combine`), `judge/` (the judge pass). |
| `analyse.py` | Validity by length (words, sentences), by folder and by whole or cut; judge counts. Writes `summary.json`. |

## Pilot

| Texts | Whole: valid | Cut: valid |
| --- | ---: | ---: |
| 40–79 words | 9 / 10 | 9 / 10 |
| 80–149 words | 10 / 10 | 10 / 10 |
| 150–249 words | 10 / 10 | 10 / 10 |
| 250–400 words | 10 / 10 | 10 / 10 |

The one invalid text in both was a line of program output (now filtered out of the import). First-pass validity of
the whole texts was 37 of 40; the rest passed on the retry. The judge (`judge-batch.mjs --mode full`, same model)
accepted 15 of 17 whole circuits of 150–400 words and 8 of 19 cut ones (3 and 1 rows got no usable verdict); most
rejections in both were an "and" between two modifiers of one noun ("political and economic differences") written as
a discourse word. Codex wrote about 4.6 words a second whole and 3.8 cut. Decision: texts of up to 250 words are
written whole; longer ones are cut into parts of about 150 words at points no wire crosses.

## Run (2026-11-29/30)

| Count | What |
| ---: | --- |
| 6,364 | texts (6,101 training rows, 263 held-out rows) in 6,419 parts; 36 texts over 250 words cut |
| 6,325 | texts with a valid circuit after up to three attempts (99.4%); 722 invalid answers were seen on the way |
| 335 | Codex calls, 31 process-hours, at most 4 processes |
| 258 / 262 | held-out circuits judged: 230 accepted, 28 corrected |
| 289 / 298 | circuits of the 300-row training sample judged: 246 accepted, 43 corrected |

Validity by length and by sentences is in `summary.json` (`analyse.py`) and in the dataset's
`syntax/train/general/long-texts/README.md`. A judge part, once written, is never rewritten (`long-label.mjs combine`);
rows that got a circuit later are in the `*-late-NN.csv` parts.
