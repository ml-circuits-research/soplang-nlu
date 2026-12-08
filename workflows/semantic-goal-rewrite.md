[Home](../docs/README.md) › [pworker](../docs/tools/pworker.md) › Semantic-goal rewrite workflow

# Semantic-goal rewrite workflow

This page: the pworker workflow that rewrites the training goals the DeepSeek filter rejected and judges the goals not
judged yet, in `webmeet-dataset/semantic-goal/train`. Kind: How-to and Reference.

Owner rule: a rejected goal is never dropped; it goes to a stronger writer, and what still fails stays queued with its
attempts. The original goal is never lost: an accepted rewrite takes the goal column, and the original goes to
`replaced_goals`.

## Files

| File | Contents |
| --- | --- |
| [semantic-goal-rewrite.json](semantic-goal-rewrite.json) | The phase map, one run per goal |
| `tools/sg-rewrite-step.mjs` | The program steps, run as host operations: `select`, `prepare`, `check`, `decide`, `store`, `commit` |
| `lib/content-cover.mjs` | The dropped content word check |
| `lib/train-filter.mjs` | The case 30 check (`shownReplyStandIns`), the `ds_verdicts` column |
| `tests/benchmark/semantic-goal/rewrite-rejected.mjs` | The shared helpers: checks, the writer's list of frequent faults, how a row is changed |
| `$SOP_NLU_LOCAL_DATA/semantic-goal/rewrite-rejected/wf/` | The rows files, the constant prompt heads, one folder per goal (`state.json`, `out.json`), the dataset lock |
| `$SOP_NLU_LOCAL_DATA/semantic-goal/rewrite-rejected/attempts.jsonl` | Every goal handled, with its rounds; `queue.json` is built from it |

## The way of one goal

| Phase | Kind | What it does |
| --- | --- | --- |
| `begin` | code | Makes the goal's folder and writes its state |
| `prepare` | host op | Ends a goal whose row changed (`stale`); a goal rejected as a whole goes to `store` as queued; a goal not judged goes to `judge`; else builds the writer's request |
| `write` | model `writer`, batched | Rewrites the goal with DeepSeek's cause |
| `check` | host op | Form and schema, completeness, case 30, dropped content words. A failing rewrite goes back once to `writeStrong` with the findings, without a judge call; failing again, it counts as a failed round |
| `writeStrong` | model `writer-strong`, batched | The bounce after failed checks, and every repair round |
| `judge` | model `judge`, batched | One verdict, final (owner, 2026-12-08). The answer is one JSON object per goal: a verdict per wire and one for the goal |
| `decide` | host op | Stores the verdict in `semantic-goal/verdicts/`. Accepted: `store`. Rejected and round < 2: a repair round with the judge's findings per wire. Else `store` as queued |
| `store` | host op | Under a lock: writes the train row (rewrite in the goal column, original in `replaced_goals`, `written_by` +`<engine>-fix`, `accepted_by` the judge, `ds_verdicts`), appends the attempt |
| `commit` | host op | One `webmeet-dataset` commit of `semantic-goal/train` and `semantic-goal/verdicts` every 100 stored goals. Never pushed |

At most 3 judge calls per goal: round 0 and 2 repair rounds. A model answer that is invalid is asked again alone;
still invalid, it goes on as unanswered (`unanswered`, `judgeInvalid`), never failing the batch.

## Batches

The writer and judge phases are batched: the shared prefix is the constant head (`writer-head.txt`,
`judge-head.txt`, made by `select`), and the goal's own text is the last template parameter. About 10 items per call
(`batching.<tier>.maxItems`), with 4-8 calls in parallel per engine, so the job runs about 80 goals at once
(`--parallel 80`).

## Run it

```sh
cd /home/salboaie/work/sopworlds
node soplang-nlu/tools/sg-rewrite-step.mjs select --limit 50     # prints the rows file
pworker job submit soplang-nlu/workflows/semantic-goal-rewrite.json --purpose sop:semantic-train-judge \
  --rows <rows file> --cwd /home/salboaie/work/sopworlds --parallel 80 --name sg-rewrite
pworker job wait <id>
node soplang-nlu/tools/sg-rewrite-step.mjs commit --force        # the goals stored after the last commit
```

## What pworker needs for it

| Need | State |
| --- | --- |
| Host operations `sg-rewrite-step` and `sg-rewrite-commit` in the configuration | Asked for, 2026-12-08 |
| `batching.writer`, `batching.writer-strong`, `batching.judge` with `enabled: true`, `maxItems: 10` | Asked for, 2026-12-08 |
| The engine that answered (`x-pworker-upstream`) given to phase code, for `written_by` and `accepted_by` | Missing in pworker, asked for, 2026-12-08 |
