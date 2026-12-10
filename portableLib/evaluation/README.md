# Held-out portable parity and speed

See the [measured results](RESULTS.md) for the longer reader panels and the [bounded decision comparison](DECISIONS.md) for the disjoint beam-8 and segment projection results.

Build the archives and bundle as described in [Portable NLU](../README.md), then run the
benchmark against the sibling WebMeet dataset checkout. The runner requires
the same native Python environment, weights, selector and lexicon used for
the browser build.

```sh
node portableLib/evaluation/heldout.mjs --output /tmp/portable-heldout.json
node portableLib/evaluation/summarize.mjs /tmp/portable-heldout.json
```

The syntax sample uses the existing `syntax/eval/nlu` corpus. Each distinct
source text is classified by the research reader's word tokenizer. Within
each length stratum the smallest SHA-256 values of the fixed seed and row
identifier select the sample. This gives every eligible row in the stratum the
same sampling opportunity independently of its reading. Six quotas cover 128
texts, oversampling long messages so the pooled match fraction represents
the sampled mixture. Use stratum counts for length-specific interpretation.

The contextual sample uses 12 comparably seeded rows from
`semantic-goal/eval/fresh` with a nonempty context of up to 140 words and an
input of up to 100 words. Both implementations read the original context
before the turn under test.

The benchmark runs Node and uses the actual browser bundle and model archives.
It opens the public syntax reader on each side and uses the public semantic-goal
API. brainVSS uses beam width eight and returns up to three readings. Pass
`--brain-beam 1` for a separate greedy run. rVSS uses the beam in its installed
checkpoint. Syntax comparison checks the exact ordered candidates,
rejected circuits and error, and reports the normalized circuit comparison
separately. Goal comparison checks ordered kinds and circuits plus errors.
When goal readings differ and their input syntax or hints differ, the
benchmark replays the native pieces on the portable goal layer to locate the
difference.

Paired wall time includes syntax segmentation and validation. Goal timings
include all syntax inference and semantic processing invoked by the goal
pipeline. The runner warms each model and uses a fixed row hash to choose
side order. This measures steady execution in Node on the test host
and excludes installation and archive download time. The raw JSON output can
contain attributed source text and circuits for mismatches. It is kept outside
the repository. Pass `--case <source-path>#<data-row>` to replay a particular
case. Repeat the option to replay several cases. Use `--dist` to compare an
isolated set of compiled artifacts against the installed reference, and
`--syntax-only` for the original 128 syntax cases without rerunning goals.
The latter requires the selected reader and shared assets, and works for
`--reader rvss` with an rVSS-only distribution.
