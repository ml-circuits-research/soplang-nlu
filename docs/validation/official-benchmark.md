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

| Part | What |
| --- | --- |
| Short messages | A fresh random 10% of NLU's messages, with a new seed every run. |
| Joined texts | 10% of those joined into long texts, about 8 texts of 20 messages: the cutting and stability test. |
| Real long texts | A fixed set of 100 very diverse real long texts in `nlu/long-texts/`. |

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
- **Readers may give 1-3 readings**; the planned table reports GOAL at top-1 and top-3, the mean number of readings
  and the ask rate ([How a circuit is judged](judging-a-circuit.md#readers-may-return-1-3-circuits)).

The NLU set itself is described on [The datasets](../evaluation/datasets.md#nlu-the-held-out-set).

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

## State on 2026-11-29

The NLU labels exist (15,983 of 16,000 messages); the held-out long texts are chosen and being labelled; the first
NLU runs are being prepared (`eval-results/2026-11-29-nlu-benchmark/`). No official GOAL is reported yet; the
numbers will be on the [status page](../STATUS.md).

---

Next: [rVSS: the current model](../rvss/current-model.md) · Up: [Validating circuits](README.md)
