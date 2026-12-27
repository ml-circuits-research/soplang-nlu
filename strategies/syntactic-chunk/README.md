# syntactic-chunk

The words of a message in groups, as one flat kind of wire, for tools that need less than the full circuit of the `syntax`
schema (owner, 27 December 2026). In the making: today the wires are made from the reading of a syntax reader; a small model
that writes them straight from the words is to follow.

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
| `store.mjs` | Readings, votes and the models' answers as compressed CSV files, training and held-out messages apart |
| `from-circuits.mjs` | The same wires from the circuits that `webmeet-dataset/syntax/train` already holds: counts by how each was accepted, and a random sample to judge |
| `settle.mjs` | The messages on which the readers differ, as packets for a language model (through pworker), and its answers |
| `calibrate.mjs` | How well a model settles it, against labels that a judge has read and found right |

Tests: `node --test tests/syntactic-chunk.test.mjs`.

**Labels.** spaCy and rVSS read every message, brainVSS those on which the two differ. rVSS and brainVSS learned partly from
labels that spaCy had voted on, and read with the same segmenter, so all three can be wrong together: a sample of what they
agree on is read by a judge too.
