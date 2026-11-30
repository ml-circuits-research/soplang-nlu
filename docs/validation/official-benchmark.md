[Home](../README.md) › [Validating circuits](README.md) › The official benchmark

# The official benchmark

This page: the owner's decision of 2026-11-29 that the held-out NLU set is the official benchmark for every
formalization strategy, what a run contains, how it is scored, and the long-text checks beside it. Kind:
Explanation.

## The decision

NLU (`webmeet-dataset/nlu/`, never trained on) becomes the official benchmark for every formalization strategy, and
the **98% target** moves to it; it is no longer measured on webmeet. Webmeet coverage is not required as long as
NLU is diverse: it already has calendar, drawing and image editing, and chart requests; document editing is the
gap (journal, "Official benchmark").

Why: a sample of the dataset is not fresh for a reader that trains on every dataset text
([Held-out measurement](held-out.md)). NLU's messages are in no training layer, by rule.

## What a run contains

| Part | What it measures |
| --- | --- |
| Short messages (`sample`) | A fresh random 10% of NLU's 16,000 messages (1,600), with a new seed every run: GOAL on held-out short messages, the number the 98% target is about. |
| Joined texts (`concat`) | 10% of that sample (160 messages) joined in a random order into about 8 texts of 15-25 messages: whether a reader keeps its accuracy when the message ends are not given, and where it cuts. |
| Real long texts (`long`) | The fixed 100 very diverse real long texts of `nlu/long-texts/` (263 rows): structure above the sentence, paragraphs of 40-400 words and 5 whole documents. |

The other long texts of the same import go to `syntactic/general/long-texts/` for training. The 100 held-out ones
are 95 paragraphs of 40 to 400 words in fixed quotas by kind (requests, meeting notes and transcripts, how-tos,
news, prose, scene descriptions, encyclopedic text, stories) and 5 whole documents of 1,000 to 3,000 words; the
criterion was fixed before any of them had a circuit
(`webmeet-dataset/nlu/long-texts/README.md`).

## How it is scored

- **GOAL, judged.** NLU's labels are Codex's alone (written by Codex Sol, checked by a second Sol pass, 300 of 300
  confirmed by Codex Astra), so exact match against them would measure agreement with one model's conventions.
  A circuit equal to a variant is L9; a different circuit a judge finds plausible is **L10 and is added as a
  variant** (`sop2`, `sop3`).
- **Readers may give 1-3 readings**: a message counts when one of them is acceptable. The table also gives GOAL with
  the first reading only, the mean number of readings, how many messages get a single reading and how many of those
  single readings are wrong (rejected by the judge) ([How a circuit is judged](judging-a-circuit.md#readers-may-return-1-3-circuits)).
  A combination such as `spacy+rvss` is scored as one reader: the two-reading rule, one reading when both write the
  same circuit, both otherwise ([The two-reading rule](two-readings.md)).
- **The judge is Codex Sol** (`gpt-6.2-sol`, `judge-batch.mjs --mode full`). Codex Astra is never used for judging.
  A circuit equal to the label or a variant needs no judge (L9); a circuit an earlier run judged keeps that verdict
  (L8 when accepted).

The NLU set itself is described on [The datasets](../evaluation/datasets.md#nlu-the-held-out-set).

## How to run it

One command per step, from `soplang-nlu`; each step can be run again and keeps what exists. The run folder is
`eval-results/<date>-official-<seed>/`.

```sh
S=tests/benchmark/syntax/official/run-official.mjs
node --max-old-space-size=8000 $S all --seed 7 --readers spacy,rvss --combine spacy+rvss   # draw, read, count, table
node --max-old-space-size=8000 $S judge --seed 7 --judge      # Codex Sol judges what waits (refuses above --max-rows 2000)
node --max-old-space-size=8000 $S publish --seed 7            # accepted new circuits become variants (L10) in nlu/
node --max-old-space-size=8000 $S report --seed 7             # README.md and results.json again, with the verdicts
```

| Step | What it does |
| --- | --- |
| `prepare` | Draws the 10% sample (seeded order of the texts), draws 10% of it for the joined texts (`make-texts.mjs sample`), lists the 263 long-text rows (`make-texts.mjs rows`), keeps the labels before the run. |
| `read` | Runs spaCy (`run.mjs`) and rVSS (`run.mjs` on the sample, `stream.py` with safe cuts on the joined and long texts), one process at a time, or takes a reader's output from a file (`--from brainvss.sample=<file>`), so that brainVSS and rVSS can decode on another machine. |
| `judge` | Collects the readings that are no variant and have no earlier verdict, writes packets and Codex parts, prints how many rows and calls Codex would take. Calls Codex only with `--judge`. |
| `publish` | Adds every circuit judged acceptable in the run to its message's variants (`addVariant`: `sop2`, `sop3`); the Codex label stays primary. Commit the dataset after `tools/layers.mjs check`. |
| `report` | Writes the folder's README: per part and per reader, GOAL with L8/L9/L10, rejected, waiting, readings, single readings. |

| Input format of `--from` | Lines |
| --- | --- |
| `sample`, `long` | JSONL `{id, text, sop, readings?}`, found by text; `readings` holds 1-3 circuits in order of preference. |
| `concat` | JSONL per joined text `{id, parts: [{a, b, sop}]}` (parts in word positions) or `{id, sop}`, or `stream.py`'s own lines. |

Memory: only the labels of `nlu/` and the registry lines of the run's messages are read (`readRegistry(dir, {texts})`),
so a run stays near 1 GB; earlier runs' verdicts on nlu come from their folders (nlu circuits are not put into the
registry, since nlu is held out). CPU only.

## The concatenation check

An earlier note of the same day (journal, "Long-text benchmark by concatenation") gives the method for the joined
texts: join a run's sampled messages into long texts in random order, read each long text with the streaming
reader, and check that the result equals the concatenation of the circuits the same reader writes for the messages
one by one (and, separately, of their labels). It tests cutting and stability on long inputs without adding long
sets to the datasets.

Known limits:

- joined messages have no ties across sentences (pronouns, ellipsis, lists over lines), so real long texts are
  still needed for structure above the sentence;
- at a junction a merged reading can be genuinely plausible ("open the file" + "report it"), so junction merges are
  counted apart, and messages without a final mark are joined with a sentence boundary.

## Splitting long texts

Owner's decision (2026-11-29): very long texts are formalized in parts, never cut arbitrarily.

| Rule | Detail |
| --- | --- |
| Where to cut | Only where no wire crosses: a top-level boundary found from the reader's own structure; punctuation is only evidence. |
| Joining | The parts' circuits are concatenated in text order, wire ids renamed; wire order is kept and matters. |
| Ties across a cut | Recommended, not required; a later pass reads neighbouring parts together to add them. |

The streaming reader for rVSS (`tests/benchmark/syntax/longtext/`) cuts where its stack is empty, nothing is held
aside, no beacon waits, the whole beam agrees on a confident close and a lookahead sees no reopen, point or gather
across the cut; the atlas of the previous part is kept as read-only context. brainVSS needs reopen, point and the
atlas first. The same idea is in brainVSS B0's blocks and the book's "structures of states"
([brainVSS](../brainvss/README.md)).

## State on 2026-11-30

The first NLU runs read all 16,000 messages (`eval-results/2026-11-29-nlu-benchmark/`: GOAL spaCy 86.3%, rVSS 71.5%).
The official run script exists; its first dry run (seed 1, spaCy and rVSS, no Codex call) is
`eval-results/2026-11-30-official-1/`: 499 circuits wait for Codex (441 of them long-text rows, 24 calls). No official
GOAL is reported until a run is judged.

---

Next: [rVSS: the current model](../rvss/current-model.md) · Up: [Validating circuits](README.md)
