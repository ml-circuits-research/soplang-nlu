# syntacticSegmenter pretrained on plain prose (plan step 9, 2026-12-06)

Plan step 9 ([plan](../../brainvss/plan.md)): the segmenter's encoder first learns, with no labels, to guess a
hidden word from its context in plain prose (masked-word prediction). It then trains on the same circuit labels as the
f0 model. **One difference against f0.** Run name: **p0**.

Status: **prepared and checked on CPU; not yet trained on the GPU.**

Code: [strategies/syntactic-segmenter](../../../strategies/syntactic-segmenter/README.md) (`pretrain-extract.py`,
`pretrain-corpus.mjs`, `segmenter.py --pretrain`). The f0 model and how it was measured:
[2026-12-06-syntactic-segmenter](../2026-12-06-syntactic-segmenter/README.md).

## Why it may help

| Point | Reason |
| --- | --- |
| Labels vs. what we are judged on | Most of our 1.1 M labelled messages are short commands. We are judged on real prose. |
| What goes wrong | The diagnosis puts part of speech and rare words first. Plain prose shows how words are used, with no labels needed. |
| Doubt | With 1.1 M labels already, the gain may be small. |

## The one difference

| | f0 | p0 |
| --- | --- | --- |
| Labelled data | `$SOP_NLU_LOCAL_DATA/syntactic-segmenter/data.jsonl`, fold 0 | the same file and fold |
| Vocabulary | 17,383 words, 198 gap atoms | the same lists (the run stops if they differ: `--same-vocab f0`) |
| Encoder | 6 layers, width 192, 9.49 M parameters | the same |
| Labelled training | 5 epochs, seed 1, 4,096-word batches, AdamW lr 0.001, cosine; 8,980 steps | the same. Fresh optimiser; the random generators are restored after pretraining, so batches and dropout are drawn as in f0 |
| Start of labelled training | random weights | the pretrained weights |

## The pretraining

| Setting | Value |
| --- | --- |
| Task | Masked-word prediction. In each unit, 15% of the words that are in the vocabulary are chosen and the model predicts their word id. |
| Hiding | Of the chosen words, 80% are hidden, 10% are swapped for a random vocabulary word, and 10% stay as they are (BERT's rule). A hidden word gets word id 0 (the `<pad>` row, which the labelled model never uses), no letter n-grams and shape 0. Punctuation (gap atoms) stays. |
| Output | Tied to the word embedding: a small transform, a dot product scaled by 1/√192, and a bias. This MLM head is dropped afterwards and is not saved in `tagger.pt`. |
| Words outside the vocabulary | Never predicted. Their letter n-grams are still trained, because they are context for the other words. |
| Budget | 11,500 batches of 16,384 words, which is one pass over the corpus. AdamW lr 0.001, 1,000 warm-up steps, then cosine. |
| Check | Masked-word accuracy on 2,000 held-out units (the first lines of the last corpus file, never trained on). |
| Saved | `$SOP_NLU_LOCAL_DATA/segmenter-pretrain/p0/pretrained.pt`. `--init-pretrained` starts a labelled run from it, for example a later f1 with the same vocabulary. |

## Corpus

Everything was already on disk. Nothing was downloaded, and no dataset code was run. Files are in
`$SOP_NLU_LOCAL_DATA/segmenter-pretrain/corpus/` (64 shuffled files, 2.3 GB, not in git). Counts are in `corpus-stats.json`
and `extract-stats.json` (measure.sh copies them here).

| Source and licence | What was used |
| --- | --- |
| [WildChat-1M](https://huggingface.co/datasets/allenai/WildChat-1M), revision 7d6490e, all 14 shards; **ODC-BY 1.0** | Shards read from `sop-to-action/.cache/wildchat-source/`, checksums checked against the Hugging Face tree. Only conversations that are English, not toxic and not redacted: 411,127 of 837,989. All their English turns: 793,981 user turns and 820,219 assistant turns. **8,625,754 units.** |
| [OpenAssistant oasst2](https://huggingface.co/datasets/OpenAssistant/oasst2), revision 179dd21, train split; **Apache-2.0** | English messages that are not deleted, from trees with no message in an evaluation or real-text set: 23,567 messages. **87,059 units.** |
| [GSM8K](https://huggingface.co/datasets/openai/gsm8k) main, revision 740312a, train split; **MIT** | Question and answer of 1,349 rows (calculator notes removed). 6,124 rows were left out because real segments use them. **3,848 units.** |
| All | **8,716,661 units, 186.8 M words.** That is about 10.5 M segments: 1.83 M units join two segments. 2.02 M duplicate units were dropped. |

Sources considered and **not used**:

| Source | Why not |
| --- | --- |
| Wikipedia, Simple Wikipedia, Wikibooks, Dolly-15k | CC-BY-SA |
| The Gutenberg books and Wikinews articles on disk | Small, and NLU long texts are cut from them |
| FineWeb-Edu (ODC-BY) | Would need a download. It is the obvious addition if more expository prose is wanted. |

### How the corpus is cut and filtered

| Step | What |
| --- | --- |
| Segments | Each document is cut by the reader's own segmentation (`lib/syntax.mjs readerInput {segments: true}`): sentences, list items, lines. Code blocks are left out. |
| Tokens | Words and gap atoms exactly as the reader reads them. Gap atoms keep their first 3 characters, as in `build-data.mjs`. |
| Prose filter | 3-120 words; at least 75% of the words made of letters; no code marks (`{}<>=\|_~` and backquote) and no URLs; at most half of the letters upper case; at least 97% of the letters ASCII. Of 17.2 M segments, 13.0 M passed. |
| Units | A unit is one segment. With probability 0.25 it is joined to the next kept segment of the same document, like `--concat` in labelled training. |
| Dedup and order | Units are deduplicated by their lower-cased words and written in random order. |

### Evaluation texts left out

**By source id (whole conversation, tree or row)**, in `pretrain-extract.py`:

| Rule | Left out |
| --- | --- |
| WildChat conversations in the evaluation bucket of the real-turn split (`select.py`: sha256(`official-real-2\0wildchat\0<hash>`) mod 10 = 0), on every shard | 85,152 |
| WildChat conversations whose hash appears in an evaluation or real-text folder | 14,650 |
| oasst2 trees with a message id or tree id in those folders | 2,879 trees |
| GSM8K train rows (`train/N`) named in those folders | 6,124 rows |
| oasst2 validation and GSM8K test (the real-turn evaluation splits) | all |

The folders scanned for ids:

- webmeet-dataset `nlu/`
- webmeet-dataset `syntax/train/general/real-*`: real segments, real-segment pieces, real-turns-pending, real-text-qa
- eval-results `*official*`, `*benchmark*`, `*public-prompts*` (MT-Bench, ARC, IFEval), `*real-segments-dev*`, and `2026-12-05-qa-formaliser`

In total 5,146 files: 15,025 hex ids, 7,658 UUIDs and 6,552 GSM8K row ids. The held-out real segments that f0 is
measured on come from these turns.

**By text**, in `pretrain-corpus.mjs`, with the same rule as the cutter's and the segmenter's training data
(`cutter/eval-texts.mjs`). A segment is excluded if any of these holds:

- it is the same normalised text as an evaluation string;
- it holds, or is held by, a qa-formaliser measure or dev text;
- half of its 6-word runs occur in evaluation strings.

The evaluation strings are 607,500 normalised strings. They come from eval-texts.mjs's folders, plus
`*real-segments-dev*`, every real segment and real-segment piece, the real-turn pool, and the real-turn import's
evaluation list. `labels.mjs loadExcluded()` is also applied (exact match).

- An excluded segment is dropped: 995,434 segments.
- When a whole document is excluded, its group (conversation, tree or row) is dropped: 87,791 groups. These are mostly short one-line turns that match a common evaluation text.

## Vocabulary (task step 2)

How words map to ids:

- `tagger.py Featurizer`: a lower-cased word gets its index in the checkpoint's `words` list, and an unknown word gets 1.
- Every word also gets its letter-case shape, hashed letter n-grams (20,011 buckets) and the gap atoms around it.
- The list is built from the labelled training words seen 5+ times, at most 20,000 (f0: 17,383 words).

brainVSS c21 and rVSS read the channel through the **copy of the whole segmenter checkpoint inside `model.pt`**, word list
included. So a checkpoint only has to be self-consistent. p0 keeps f0's exact list, so it fits the channel with no other
change.

Pretraining does not need a bigger vocabulary:

- 8.9% of the prose words are outside the list (sample of 2.1 M words; e.g. "amidst", "warmth", "advancements", "gaze").
- They are never prediction targets, but their letter n-grams are trained as context.

**A second, separate difference, not mixed into p0:** a larger word list taken from the prose (about 50 k words), or
word-piece targets, so that rare words are also predicted. It would change the checkpoint's word list (still
self-consistent) and the model size: about +6 MB at 50 k words in float16.

## CPU smoke tests (done)

| Test | Result |
| --- | --- |
| Full data, `--same-vocab f0` | Same 559,781 training rows, 17,383 words, 198 gap atoms and shape as f0 |
| Pretraining, 10-30 steps of 16,384 words | Runs; loss starts at 10.2 (ln 17,383 = 9.8) |
| Small run: 30,000 rows, 200 pretraining steps of 4,096 words | Masked-word accuracy 0.2% → 9.8% |
| Small run: pretraining + 1 labelled epoch, saved | Loads through `tagger.py load` (the brainVSS path); `segmenter.py measure` runs from the snapshot |
| `--init-pretrained` | Runs |
| Memory | Main process at most 6.9 GB; 6 spawned data workers |
| Data workers | One worker makes a 16,384-word batch in 0.076 s, so 6 workers do not hold the GPU back |

The first smoke test showed logits that were far too large (loss 43, because the embedding is drawn N(0, 1)). The 1/√d
scale fixed it before anything was trained.

## Running it

Run with the GPU free. The script refuses to start while another process uses the GPU, and waits for the GPU lock by
itself.

```sh
# stop the local Qwen server first (its pause script), then:
bash $SOP_NLU_RUNS/2026-12-06-segmenter-pretrain/train.sh          # writes $SOP_NLU_LOCAL_DATA/segmenter-pretrain/p0/, prints TRAINED
bash $SOP_NLU_RUNS/2026-12-06-segmenter-pretrain/measure.sh        # CPU only, about 5-10 min; Qwen can run again
```

**Time: about 1-2 h on the GPU.**

| Phase | Time |
| --- | --- |
| Loading | about 2 min |
| Pretraining | 11,500 steps of 16,384 words. Estimated 0.15-0.4 s per step, so 30-75 min. Not measured on the GPU: it was busy. |
| Labelled phase | f0 took 30 min beside Qwen; alone about 25-30 min |

To shorten the run, lower `--pre-steps` in `train.sh`. The cosine schedule follows the step count. Code snapshot:
commit 563abe84, `$SOP_NLU_LOCAL_DATA/segmenter-pretrain/snap-563abe84`.

## Measurement plan

| Step | What |
| --- | --- |
| Messages | The same held-out messages as f0: fold 1, 5,000 per group (seed 20261205). `measure.sh` checks that the held-out reference rows are byte-identical to f0's. |
| Measures | Every head (role, start, verbs with clause form, noun-phrase spans F1, slot, ties), with the c19 tagger on the same messages. The cut against f0's stored prediction (`cut-compare.mjs`). |
| f0 on held-out real segments | role **95.47%**, np spans F1 91.4%, slot 90.5%, exact cut 79.1% (attach 64.8%) |
| Kept if | p0 gains **at least 1 point on real text**, in role or in exact cut on real segments (or on real-segment pieces) |
| If kept | Retrain brainVSS with the c21 recipe and p0 in place of f0 (**c22**), then train f1 the same way for the records' channel (`--init-pretrained`, same vocabulary). A cutter-split comparison model (the 85.1% exact-cut figure) would need its own pretraining, because its vocabulary differs. |

## Files

| Path | Contents |
| --- | --- |
| `train.sh`, `measure.sh` | The GPU run and the CPU measurement |
| `corpus-stats.json`, `extract-stats.json` | Corpus counts (written by measure.sh) |
| `heads-p0-heldout.json`, `cut-p0-heldout.md`, `train-p0.log`, `manifest-p0.json` | Results (written by measure.sh) |
| `$SOP_NLU_LOCAL_DATA/segmenter-pretrain/` (not in git) | `corpus/`, `docs/extract-stats.json`, `p0/` (checkpoint `tagger.pt`, `pretrained.pt`) |

To rebuild the corpus (about 8 min, CPU):

```sh
O=$SOP_NLU_LOCAL_DATA/segmenter-pretrain
~/nlp-venv/bin/python -I strategies/syntactic-segmenter/pretrain-extract.py --out $O/docs   # WildChat from $SOP_NLU_LOCAL_DATA/sources/wildchat
node strategies/syntactic-segmenter/pretrain-corpus.mjs --docs=$O/docs --out=$O/corpus --shards=8
rm $O/docs/*.jsonl       # the extracted documents are only an intermediate step
```
