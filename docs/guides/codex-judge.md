[Home](../README.md) › [How-to guides](README.md) › Judge and write with Codex

# Judge and write circuits with Codex

This page: how to have Codex judge a part of circuits (verdict or full mode) or write circuits for messages, how to
run large jobs in steps, and what it costs in time and usage. Kind: How-to guide.

Why Codex and how far it is trusted: [The judges](../validation/judges.md). Publishing the results:
[Publish Codex verdicts](codex-publish.md).

## Before you start

- The Codex CLI is installed and logged in; calls run on Codex's side, so the local machine only waits.
- Commands run from the `soplang-nlu` folder, with `webmeet-dataset` beside it.
- Keep work files under `eval-results/<run>/` or `.local-data/`, never in `/tmp`.

## Judge a part

1. Make a CSV part with the columns `n,text,sop` (optionally `alt`, a second circuit, and `label_state`).
2. Run the judge in full mode:

   ```sh
   node tests/benchmark/syntax/codex/judge-batch.mjs <part.csv> \
     --mode full --rows 150
   ```

3. Read the verdicts in `<part>.verdicts.jsonl`, one line `{n, grade, note[, sop]}`; a rejection carries a corrected
   circuit in `sop`, already checked with `validateSyntax`. `<part>.verdicts.log` has the prompt and answer sizes and
   the seconds of each call.

| Option | Use |
| --- | --- |
| `--mode full` | Verdicts plus corrections. The standard for labels. |
| `--mode verdict` | Accept or reject only (default, 400 rows per call); a cheap filter whose rejections need a second look. |
| `--rows` | Rows per call; 150 for full mode, up to 200 for parts whose circuits are mostly right. |
| `--model`, `--effort` | Default `gpt-6.2-sol`, `medium`; `gpt-6.2-astra` for an independent check. |
| `--out` | Another verdicts file. |

**Resume.** Run the same command with the same `--out`: rows already judged are skipped. Rows whose answer failed the
check are asked once more within the run.

## Write circuits for messages

1. Make a CSV part with the columns `n,text`.
2. Run the writer:

   ```sh
   node tests/benchmark/syntax/codex/write-batch.mjs <part.csv> \
     --rows 125
   ```

3. The circuits are in `<part>.circuits.jsonl` (`{n, text, sop}`); only circuits that pass `validateSyntax` are kept,
   and rows without one are sent once more. The file is appended to, so a stopped run can be started again.
4. If the labels need a check, build a judge part (`n,text,sop`) and run `judge-batch.mjs --mode full` on it.

The prompt holds the schema, the judges' rules and ten accepted example circuits, identical in every call. For
`syntax/eval/nlu/`, `codex/nlu-label.mjs` does steps 1 and 4 and the publishing: `prepare`, then `judge-parts`, then `publish`
([2026-11-29-nlu-codex](../../eval-results/2026-11-29-nlu-codex/README.md)).

## Run large jobs in steps of 50,000 rows

For the bulk labelling of the general corpora the queue is cut into **steps of at most 50,000 rows**, each in its own
folder of packets, run, published and committed before the next:

```sh
node tests/benchmark/syntax/bulk/codex-step.mjs <NN> --size 50000
tests/benchmark/syntax/bulk/codex-run.sh <step folder> 8 judge 150
```

`write-step.mjs` does the same for messages the readers have not reached (run with `write`). `codex-run.sh` is
resumable and writes `<folder>/STOP` when a call reports the usage limit, so no further packet starts.

## Time and usage, as measured

| Job | Measured |
| --- | --- |
| Verdict mode | About 280 tokens per row (commit `3aeb58a`). |
| Full mode, 150 rows | About 80,000 prompt characters, about 31,000 tokens, 68-82 s per call (Astra check log). |
| Calibration | 3,657 rows in 52 calls, about 29 minutes at 4 in parallel. |
| syntax/eval/nlu/ writing | 209 calls of up to 125 rows, mean 194 s per call. |
| syntax/eval/nlu/ self-check | 133 calls of up to 200 rows, mean 71 s per call. |

Parallel processes: 4 to 8 were used on the unverified webmeet messages, up to 10 for the bulk labelling.

**Usage limits.** On 2026-11-29 at about 07:00 Codex stopped with a usage-limit message ("try again at Dec 2nd")
after 41,497 rows of the unverified webmeet job. The limit is a usage window, not a share of the subscription: an
estimate of the share used (13-14%) was wrong. The owner can reset it; it resets every 3 days. Owner's direction:
use Codex confidently and as much as useful.

## Pitfalls

- Test a correction with `validateSyntax(text, sop).valid`, never by its length: an early version let 199 invalid
  corrections through.
- Verdict mode over-rejects (60 of 166 good circuits in the pilot); do not publish its rejections without a full-mode
  second look.
- A self-check by the same model is not an independent measure; ask Astra or Opus for a sample.
- Find rows by text when joining verdicts to the dataset, never by file and row.

---

Next: [Publish Codex verdicts](codex-publish.md) · Up: [How-to guides](README.md)
