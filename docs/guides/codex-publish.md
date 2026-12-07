[Home](../README.md) › [How-to guides](README.md) › Publish Codex verdicts

# Publish Codex verdicts

This page: how to turn Codex's (or an Opus judge's) verdicts and corrections into registry lines and dataset labels
without overruling earlier judges, how to publish the corrections of a benchmark run, and how to keep files small
enough for GitHub. Kind: How-to guide.

Before: [Judge and write with Codex](codex-judge.md). What a label and a variant are:
[How a circuit is judged](../validation/judging-a-circuit.md#variants-several-acceptable-circuits).

## Publish judged packets: publish-opus

A folder of judged packets (`packet-NN.csv` with `.verdicts.jsonl` beside each) is published with:

```sh
node tests/benchmark/syntax/vibe/publish-opus.mjs <folder> \
  --tag <name> --judge gpt-6.2-sol --keep-judged --dry
```

1. Run with `--dry` first and read the counts.
2. Run again without `--dry`.
3. Commit in `webmeet-dataset` (registry file and changed CSVs) and the verdict records in `soplang-nlu`.

What it writes:

| Where | What |
| --- | --- |
| Registry | Judgments added to the verdict cache under run `<tag>`: one per judged circuit, and each correction as an accepted one. |
| Labels | Every accepted circuit (the packet's, or the correction) added to its message's variants. |

**Always pass `--keep-judged` for Codex.** With it, a label a judge already accepted or wrote is never dropped or
replaced; its row only gains variants. Without it the publishing judge overrules earlier judges. Codex is the cheaper
judge, so its verdicts must not overrule a stronger one.

| Option | Use |
| --- | --- |
| `--tag` | Name of the new registry file; an existing file is never overwritten. |
| `--judge` | The model, recorded in every line. |
| `--source` | The reader that wrote the packets' circuits (default `spacy`; `rvss` for rVSS circuits). |
| `--keep-judged` | Never drop or replace a judged label. |

For a Codex first pass in verdict mode over rows taken from Opus packets, `codex/split.mjs <dir> <packets-dir>` first
splits the accepted rows (ready for publish-opus) from the rejected ones (renumbered packets for a stronger judge,
without Codex's reasons, so that judge is not anchored on them).

## Publish the corrections of a benchmark run

After `judge-publish.mjs` has published a run's verdicts, the judges' corrected circuits for rejected circuits
(`judging/corrections-<k>.jsonl`) are published with:

```sh
node tests/benchmark/syntax/publish-corrections.mjs <run-folder> \
  --tag <name> --judge <model> --dry
```

Every correction valid for its text becomes an accepted registry line (source `judge`) and a variant of its message
(`accepted_by` `written`). On fresh f it published 143 registry lines and 75 labels for messages with no accepted
circuit.

## Publish circuits Codex wrote

Circuits from `write-batch.mjs` with no judge pass (owner's decision for the bulk general corpora: one Codex pass)
are published per write step:

```sh
node --max-old-space-size=24000 \
  tests/benchmark/syntax/bulk/publish-written.mjs <step folder> --dry
```

Each valid circuit becomes the label of a message that has none; `source` and `accepted_by` are `codex`. For `syntax/eval/nlu/`
use `codex/nlu-label.mjs publish <work-dir>`.

## Keep files under about 40 MB

GitHub warns about files over 50 MB and refuses files over 100 MB. Keep every committed file under about 40 MB:

- publish-opus splits its registry file into `<tag>-01.jsonl`, `-02`, ... when it would pass about 35 MB;
- bulk provenance files are split the same way (`verified/2026-11-29-bulk-general-NN.jsonl`);
- large intermediate files (decoded circuits, scores, models) stay in `$SOP_NLU_LOCAL_DATA`, which is not in git;
- before committing, list the files over 40 MB in the working tree: `find . -size +40M -not -path './.git/*'`.

## Pitfalls

- Messages are matched by text; texts that are gone (spelling corrections, deleted copies) are skipped and counted.
- Do not run a publisher while another session writes labels; label tools rewrite whole CSV files.
- The Node label tools need a large heap with 1.1 million messages: `--max-old-space-size=24000`.
- Commit each publish as its own step, in both repositories.

---

Next: [Validating circuits](../validation/README.md) · Up: [How-to guides](README.md)
