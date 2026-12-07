[Home](../README.md) › [Evaluation and labels](README.md) › The datasets

# The datasets: syntactic, legacy and nlu

This page: the three folders of `webmeet-dataset` as of 2026-11-29 (the training layer `syntax/train/` with webmeet
and the general corpora, `legacy/semantic/`, the held-out `syntax/eval/nlu/`), the corpora imported on 2026-11-29, where each
label comes from, and how long texts are kept and split. Kind: Explanation.

The webmeet messages themselves, their areas and the mirrored layers are on
[The WebMeet dataset and its labels](dataset.md). Full rules: `webmeet-dataset/README.md`,
`webmeet-dataset/syntax/train/README.md`, `webmeet-dataset/syntax/eval/nlu/README.md`.

## Three folders

| Folder | Role |
| --- | --- |
| `syntax/train/` | The dataset proper: syntactic circuits, for training. Webmeet areas plus `general/`. |
| `legacy/semantic/` | The older semantic circuits, moved here on 2026-11-28; kept for webmeet's future. |
| `syntax/eval/nlu/` | Held out since 2026-11-29: never trained on, labelled by Codex only. |

Every message text is unique across the training layers, and tools find a message by its text, never by file and
row. No file holds more than 100 messages. Training tools read `syntax/train/` (and `legacy/`) by name, never the root
of the dataset, so they cannot read `syntax/eval/nlu/`.

## syntax/train/: webmeet

The four webmeet areas (drawing, diagram, document, calendar). On 2026-11-28 calibration counted 152,503 webmeet
messages without a judged label (72,491 unlabelled, 80,012 settled by agreement). Over the two days they were
settled this way:

| Step | Result |
| --- | --- |
| Rule B, no judge | 51,231 agreement labels verified, 15,184 changed to the circuit spaCy and rVSS both write. |
| Codex, full mode | 100,936 of the other 101,118 judged; judged labels kept. |
| Hard half | Level 4 by Opus (3,746 labels); level 3 by Codex in two passes. |
| Fresh samples | Every accepted circuit and the judges' corrections published. |

How rule B was chosen: [Calibration](../validation/calibration.md).

## syntax/train/general/: the general corpora

Since 2026-11-28 the syntactic layer is meant to be general, not only webmeet's. Before 2026-11-29 it held 65,494
messages (CLINC150, SGD, SNIPS, generated). On 2026-11-29 the owner added more varied corpora with permissive
licences, and the parts of the earlier ones left out, in full (deduplicated against `syntax/eval/nlu/`, `syntax/train/` and
`legacy/`, spell-filtered; dataset commit `8f1c6e1b`):

| Corpus | Messages added |
| --- | --- |
| Taskmaster 1-4 | 307,010 |
| SGD (rest) | 121,206 |
| TOPv2 | 134,829 |
| TreeDST | 93,430 |
| SMCalFlow | 81,555 |
| MultiWOZ | 56,960 |
| PRESTO | 47,729 |
| Generated (Mistral) | 18,331 |
| MagicBrush | 7,147 |
| NLU++ | 2,602 |
| FB multilingual 2019 | 1,657 |
| SNIPS (rest) | 1,444 |
| CLINC150 (rest) | 177 |

SLURP and HWU64 are never imported: they share text with MASSIVE, which is held out. Each folder's `SOURCE.md` gives
licence and counts. With the older unlabelled rows, the bulk labelling started from 937,166 messages without a
label. Owner's decision: keep them all and label them mostly with the readers, Codex where there is doubt
([Calibration: the general corpora](../validation/calibration.md#the-new-general-corpora-2026-11-29)).

## Where a label comes from

The `accepted_by` column (and `accepted_by2`, `accepted_by3` for further variants) says how a circuit was accepted:

| accepted_by | Meaning |
| --- | --- |
| `judge` | A judge (Opus or Codex) read the circuit and accepted it. |
| `written` | A judge wrote it as a correction, because the circuit it read was wrong. |
| `agreement` | Readers of different families wrote it alike; no judge read it. |
| `plausible` | One reader wrote it and nobody checked it yet. |
| `codex` | Codex wrote it (syntax/eval/nlu/, and Codex write steps of the bulk labelling). |

Labels written by a calibrated rule carry a provenance record in the dataset (for the bulk general labels:
`verified/2026-11-29-bulk-general-NN.jsonl`, with the rule's estimate). The judge decisions themselves stay in the
registry, `syntax/verdicts/` (72,378 judged messages on 2026-11-29). A message may have up to three
acceptable circuits, its **variants** (`sop`, `sop2`, `sop3`; decision [D15](../project/decisions.md#d15);
[How a circuit is judged](../validation/judging-a-circuit.md#variants-several-acceptable-circuits)).

**Re-judging planned.** Old agreement labels follow older conventions (one group over a whole multi-sentence
message in 37.3% of them, against 6.3% of fresh-f judged labels); the owner asked to re-judge them so that the
syntactic dataset is as correct as possible.

## legacy/semantic/

Everything the dataset held before 2026-11-27: the messages with their semantic circuits (`w.request` and related
worlds) on the extended schema, with `LEGEND.md` and `NAMES.md`. It mirrors the webmeet part of `syntax/train/` file by
file. The semantic layer stays specific to webmeet and is kept for webmeet's later work; the formalizers of this
repository read `syntax/train/`.

## nlu/: the held-out set

About 16,000 English messages of public corpora with permissive licences, chosen without a language model (test and
dev splits first, spread over domains, messages that stand alone, no duplicates):

| Source | Messages |
| --- | --- |
| MASSIVE | 4,000 |
| PRESTO | 3,000 |
| SMCalFlow | 2,500 |
| MTOP | 2,000 |
| MagicBrush | 1,500 |
| Banking77 | 1,500 |
| nvBench | 1,000 |
| Taskmaster-1 | 500 |

| Rule | Meaning |
| --- | --- |
| Never trained on | No formalizer, model or rule set is trained, tuned or fitted on it. |
| Codex only | Circuits written by Codex Sol, checked by a second Sol pass; never by spaCy or rVSS. |
| Split by dialogue | A dialogue is either here or in training, never both. |

Labels: 15,987 circuits written that pass the checker; 15,767 accepted by the self-check, 216 replaced by the
judge's correction; 15,983 labels published. Because the self-check is the same model, Codex Astra judged 300 random
labels independently: 300 accepted ([2026-11-29-nlu-codex](../../eval-results/2026-11-29-nlu-codex/README.md)).
`syntax/eval/nlu/` is the [official benchmark](../validation/official-benchmark.md).

## Long texts

| Folder | What |
| --- | --- |
| held out | `syntax/eval/nlu/long-texts/`: exactly 100 held-out long texts: 95 paragraphs of 40-400 words and 5 documents of 1,000-3,000 words. |
| training | `syntax/train/general/long-texts/`: The other long texts of the same import, for training (being added on 2026-11-29). |

Long texts are formalized in parts cut only where no wire crosses, joined in text order
([Splitting long texts](../validation/official-benchmark.md#splitting-long-texts-in-v1)).

## Files and size

Registry and provenance files are split into parts of at most about 35 MB (GitHub limits; publishers do it
themselves). With about 1.1 million messages, the Node label tools need a larger heap
(`--max-old-space-size=24000`) ([Insights](../project/insights-2026-11-29.md#process-lessons)).

---

Next: [Judge and write with Codex](../guides/codex-judge.md) · Up: [Evaluation and labels](README.md)
