# syntactic-chunk

The words of a message in groups, as one flat kind of wire, for tools that need less than the full circuit of the `syntax`
schema (owner, 27 December 2026). They can be made from the reading of a syntax reader; syntacticChunker
(`model.py`) writes them straight from the words. Its third fit, 9.1 MB in 8 bits, is in wireVM-webmeet at
`models/textVSA/weights/chunker-i8.sc.gz` and on the WebMeet page since 6.3.181; its labels are in webmeet-dataset, `syntactic-chunk/`.

| Key | What it says |
| --- | --- |
| `text` | the words of the group |
| `kind` | `verb`, `nominal`, or a small word: `auxiliary`, `modifier`, `negation`, `marker`, `conjunction`, `discourse` |
| `request` | which request of the message the group belongs to, counted from 1 |
| `verb` | the group that this one hangs from, mostly its verb |
| `role` | `subject` or `complement` of that verb |
| `marker` | the word that ties the group to it: "from", "to", "except" |
| `negated` | what the group says is denied |
| `form` | of a verb: `imperative`, `declarative`, `interrogative`, `nonfinite` |

"Remove First Review; Elowen stays."

```
@k1 syntactic-chunk text="Remove" kind=verb form=imperative
@k2 syntactic-chunk text="First Review" kind=nominal verb=$k1 role=complement
@k3 syntactic-chunk text="Elowen" kind=nominal verb=$k4 role=subject
@k4 syntactic-chunk text="stays" kind=verb form=declarative
```

| File | What it does |
| --- | --- |
| [`../../lib/chunks.mjs`](../../lib/chunks.mjs) | `chunksOf`: the wires from a reading. `rowsOf`: back to the four wires of `syntax`, to measure what the chunks do not hold |
| `read.mjs`, `read.sh` | One reader over a list of messages, in several lanes; can be stopped and begun again |
| `marks.mjs` | What a reading says of each word, so that readers can be compared |
| `vote.mjs` | A key of a word is settled when all readers agree on it, or when two do and every language model that was asked confirms them; otherwise it stays open and carries no label |
| `differ.mjs` | Where two readers differ, and the messages for the third |
| `store.mjs` | The tables of `webmeet-dataset/syntactic-chunk`: the readings, the names, the answers of the language models round by round; and `labels`, which makes from them the labels of every message, with its own names |
| `from-circuits.mjs` | The same wires from the circuits that `webmeet-dataset/syntax/train` already holds: counts by how each was accepted, and a random sample to judge |
| `settle.mjs` | The messages on which the readers differ, as packets for a language model (through pworker), and its answers |
| `send.sh` | One round: the same messages to Codex and to agy through pworker, a few hundred a request |
| `night.sh` | The third reader over the wordings on which the first two differ, when they have ended |
| `kinds.mjs` | How each kind of disagreement ends, from the answers of the language models |
| `calibrate.mjs` | How well a model settles it, against labels that a judge has read and found right |
| `model-data.mjs` | The training rows of **syntacticChunker**, a number for each word and key: from the circuits of `syntax/train` (all keys but the request) and from the dataset of the vote; an open key is -1 and teaches nothing |
| `model.py` | **syntacticChunker**, the model that writes the `syntactic-chunk` wires of a message from its words (9.5 million numbers, 19 MB): the encoder of [syntacticSegmenter](../syntactic-segmenter/README.md) with heads for each key of the wire; `pack`, `train`, `measure`, `write`. Trained through pworker, kind `workflows/jobs/syntactic-chunk-train.md` |

**Names.** Our written requests have holes for the names. The readers read each wording once, with plain names of one word
(Boston, Vienna), and `labels` carries the result over to every message that says it with other names, "First Review", "Mill 7 b".

**Requests.** `request` is not read by anyone: the writer of a message wrote each of its requests apart, and the lists keep where
each begins (`wireVM-webmeet/tools/simulation/starts162/chunk-names.py`).

Tests: `node --test tests/syntactic-chunk.test.mjs`.

**Labels.** spaCy and rVSS read every message, brainVSS those on which the two differ. rVSS and brainVSS learned partly from
labels that spaCy had voted on, and read with the same segmenter, so all three can be wrong together: a sample of what they
agree on is read by a judge too.

## Current schema limits and extension principle

**Owner principle (28 December 2026):** Whenever tools hit limits because of what the current flat `syntactic-chunk` schema
can express, the schema itself should be extended so that, in principle, **all text and syntactic relations of a sentence**
reach the `syntactic-chunk` wires as completely as possible and remain usable for both heuristics and neural models built on
them. Tool-side projections (such as `anchorWires` in `wireVM-webmeet`) should not silently drop information that is already
present in the chunk wires; and where the schema itself cannot represent a relation, fix the schema instead of piling on
heuristics.

Known limits of the current schema (one `verb` pointer and one `role`/`marker` per chunk):

- **Shared nominals and relative clauses:** A single nominal acting in two clauses (e.g. "the number we focus on is ...") can
  only carry one `verb` and one `role`, losing the inner attachment.
- **Ellipsis and nested coordination:** Coordinated clauses or nested lists cannot represent full coordination trees or
  shared elided verbs without loss (e.g. "A goes to B and C hands over to D").
- **Internal nominal structure:** Multi-word nominals are flattened to `text`, without explicit head vs. modifier or nested
  prepositional attachments inside the nominal.
- **Simultaneous `near` and `verb` attachment:** A chunk can currently point either to its governing verb or to a nearby
  nominal (`near`), not both at once.
- **Unused / unnormalized reader signals:** `syntacticChunker` computes a `verb` pointer head (`POINTERS = ['verb', 'near',
  'marker']`) where `marks.verb` is not consumed by `formatChunks`, and group confidence `sure[g]` uses the raw maximum
  without length normalization.
- **Arbitrary 20-word request-splitting gate (`WHOLE = 20`, replaced in `wireVM-webmeet`):** `messageReading` in
  `wireVM-webmeet` previously suppressed `syntacticChunker` `request` splits whenever a message had `<= 20` words. That
  arbitrary heuristic (owner decision, 28 December 2026, 10:42) has been replaced by semantic/syntactic independence
  splitting across sentence boundaries and unpunctuated run-on finite clauses, keeping elliptical continuations and
  conjunction-joined clauses whole. Future schema extensions should represent clause boundaries and shared ellipsis
  explicitly on the `syntactic-chunk` wires themselves.
