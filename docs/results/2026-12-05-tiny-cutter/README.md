# Tiny cutter: a 5.4 MB model that cuts long texts into clause pieces (2026-12-05, iterations 1-2)

The question (owner's): can a very small model cut a long text into short clause pieces, and say what each piece
attaches to, about as well as the local Qwen4 model? If so, brainVSS or another short-text reader can read the pieces,
and code joins their circuits ([cut-then-read](../../../strategies/cut-then-read/README.md)).

**Result.**

- **On the cut itself, yes.** The tiny cutter of iteration 2 matches DeepSeek's cuts better than Qwen4 does: exact cut
  38% against 29%, boundary F1 77% against 64%. It is weaker on one measure only: where it finds the right piece, it
  names the right attach word less often (77% against 81%). Against Qwen4's own cuts it is about as close as DeepSeek
  is (exact cut 30% against 32%).
- **End to end, almost.** In the strict judge on the 50 long texts, the tiny-it2 cut with brainVSS is accepted on 13
  of 50 (26%), and Qwen4's own cut with brainVSS on 15 of 50 (30%). With qa-formaliser (on DeepSeek) reading the
  pieces, it is 16 of 50 (32%) against 17 of 50 (34%). Both gaps are 1-2 texts, within the noise of 50 texts. The
  first tiny cutter (no pretraining, 5k texts) was at 10%. Most remaining rejections are brainVSS misreading a piece
  (a verb read as a noun, a passive split, technical words), not the cut.
- **What it is.** A 4-layer transformer encoder (2.8M parameters, 5.4 MB in fp16, plus a 0.4 MB tokenizer). On CPU it
  takes 4 ms per text. It learned from 23,338 texts cut by Qwen4 and DeepSeek. Before that, its encoder was pretrained
  for 4 minutes on syntax labels of 200,000 training messages.

## Short names used below

| Name | What it is |
| --- | --- |
| Qwen4 | The local Qwen4-35B-A3B (llama.cpp server, `tools/local-llm.sh`), thinking off. Free. |
| DeepSeek | DeepSeek V4.1 Flash through Mistral Vibe (`vibe:deepseek-v4-1-flash-1017`), thinking low. Paid. |
| Gemini | Gemini 4 Hydrogen low through agy. Used only in the earlier cut-then-read run, for comparison. |
| tiny-it1 | The tiny cutter trained from scratch on the first 5,365 long training texts. |
| tiny-it1p | The same model and data, but its encoder was first pretrained on syntax labels (below). |
| tiny-it2 | tiny-it1p's recipe on all 23,338 training texts, adding 3,435 more long texts and 19,093 short ones. |
| style token | The first input unit names the writer whose cut the model should imitate: `<deepseek-flash>` or `<qwen4-35b-a3b>`. The two writers cut differently, so the model learns both styles. It uses the DeepSeek style unless the text says otherwise. |
| exact cut | The same pieces (kind, joint words, piece words) and no other. |
| boundary F1 | F1 over the places between two neighbouring words where the unit changes. A unit is a piece's words or its joint. |
| piece F1 | F1 over whole pieces (kind, joint, words). |
| attach (all) | Reference attach items whose piece is found with the same words and whose attach word is the same, over all reference items. |
| attach (found) | The same, over only the items whose piece was found. |
| joint | A linking word that opens a piece and belongs to no piece ("that", "if", "to", "and then"). |
| standalone form | A piece made into a normal sentence by a few marked edits copied from the text: inserted words `{the supplies} were procured`, and a pronoun replaced by its referent `[it -> the old printer] was slow` (owner request "modelPara"). |
| L8, L1-L6 | The strict judge's grades (`tests/benchmark/syntax/rules.md`). L8 = accepted. L1 = wrong clause. L2 = content held as discourse. L3 = wrong wire or tie. L5 = clause lost. L6 = left untied. |

## Data: `webmeet-dataset/legacy/rephrasing/`

The data is described in [its README](../../../../webmeet-dataset/legacy/rephrasing/README.md). In short:

- **Texts.** Long segments (21-150 words, and some of 11-20) of real WildChat, oasst2 and GSM8K turns from
  `syntax/train/general/real-segments/`. Short texts (1-20 words) come from the readers' training messages in
  `syntactic/`. Never from `nlu/`, the official benchmarks, or the 140 rows of the qa-formaliser measure/dev (the
  end-to-end test below). The check is by normalised text: 13 + 55 + 87 long and 12 short candidates were dropped.
- **Writers** (owner decision): Qwen4 and DeepSeek write cuts **in parallel, on different texts**, with the same
  prompts as cut-then-read. Only code checks the answers: every word is in exactly one piece or joint, the joints and
  gaps are well formed, and each attach word belongs to another piece. There is no repair, no cross-check and no vote.
  (A first plan, DeepSeek repairing Qwen's cuts, was dropped after 16 texts. DeepSeek changed 11 of them.)
- **Split** by source turn (80/10/10 by a hash of the source id).

| Pool | Writer | Texts | Valid first try | Valid after asking alone once | Kept |
| --- | --- | ---: | ---: | ---: | ---: |
| Long, 1st | Qwen4 (temperature 1.0, 1 slot) | 2,700 | 70.9% | 86.9% | 2,347 |
| Long, 2nd | DeepSeek (8 calls at once) | 4,500 | 94.2% | 98.5% | 4,434 |
| Long, 3rd | DeepSeek (6 calls at once) | 3,500 | 93.3% | 98.1% | 3,435 |
| Short | Qwen4 (temperature 0.3, 4 slots, 25 texts per call) | 20,000 | 86.4% | 95.5% | 19,093 |
| Short | DeepSeek | 10,000 | still running at the time of writing; for iteration 3 | | |

Rows in the dataset: train 23,338, dev 3,055, test 2,916.

### Generation speed and cost

| Engine and setting | Texts per hour (the whole pipeline: cut, retries, attach) |
| --- | ---: |
| Qwen4, 1 slot, long texts | about 4,500 for the cut stage alone (2,700 texts in 36 min) |
| Qwen4, 4 slots, long texts | about 3,600 for the whole pipeline (460 texts in 7.6 min); about 6,400 for the cut stage alone |
| Qwen4, 4 slots, short texts (25 per call) | about 10,000 (20,000 texts in 119 min) |
| DeepSeek, 8 calls at once, long texts | about 2,600 (4,500 texts in 103 min) |
| DeepSeek, 6 calls at once, long texts | about 3,200 (3,500 texts in 65 min) |

**Qwen4 server change** (coordinator's request, at 11:19): the server moved from 1 slot with a 32k context to 4 slots
with a 64k context (16k per slot). The local route now sends temperature 0.3 instead of the server's default 1.0.
The cut stage went from about 9.4 to 13 calls per minute (×1.4). The server's memory stayed bounded. Its RSS was
12.5 GB at start and moved between 13.4 and 14.9 GB over 2.7 hours, up and down with requests, with no steady climb.
MemAvailable stayed at 72-80 GB; it dipped while the tiny trainings ran.
Samples: `$SOP_NLU_LOCAL_DATA/cutter/mem.tsv`, every 15 s.

**DeepSeek spend** (estimated from tokens at $0.30/M input, $0.03/M cached, $1.20/M output; Vibe reports $0):

| Use | Calls | Dollars |
| --- | ---: | ---: |
| Cuts and attachments for the dataset (long and short) and standalone checks so far | 2,969 | 24.15 |
| Cross-labelling of the test texts (DeepSeek on Qwen4's test texts) | 82 | 0.69 |
| qa-formaliser piece reader in the end-to-end check | 294 | 1.63 |
| **All, at the time of writing** | | **26.46** |

The owner's budget for this iteration is about $100. About 4% of DeepSeek calls failed: Vibe stopped the call at the
turn limit, or a tool call was denied. Each failed call was retried at most twice.

## The model (`strategies/cutter/model.py`)

- **Input.** The text's words (`wordsOf` of `lib/syntax.mjs`). The marks between words become extra units
  (punctuation; a line break as ⏎), and a style token comes first. Everything is split by a 6,000-subword BPE trained
  on the training texts and the pretraining messages.
- **Encoder.** 4 layers, width 192, 4 heads, pre-norm, dropout 0.2, at most 512 subwords.
- **Four heads, one output per word**, read at the word's first subword:
  - role: joint or piece word;
  - anchor: a pointer to the first word of the word's piece, so a piece with a gap is still one piece;
  - kind: read at the anchor word;
  - attach: read at the anchor word; a pointer to the word of another piece, or to position 0 for "none".
- **Decoding.** Code groups the words by anchor and then makes the cut pass the code check. A literal must be one run.
  A joint must be the run right before its piece; other joint words become piece words. A piece that crosses another
  piece's gap is merged into it. Every predicted cut is valid (100%).
- **Pretraining** (`pretrain-data.mjs`, `model.py pretrain`): 200,000 messages of `syntactic/`, minus the excluded
  texts and minus every text of the cutter pools. For each word the encoder predicts the wire type and key that place
  it in the message's circuit. There are 10 labels, such as `nominal.head`, `clause.verb` and `relation.marker`. It
  also predicts whether the word starts a new wire. 3 epochs took 4 minutes, and the label accuracy reached 97%.
- **Training.** 20-30 epochs, batch 64, AdamW. With probability 0.5, two training texts are joined into one longer
  text, so the model sees longer inputs. The checkpoint with the best dev exact cut is kept.
- **Where it ran.** On the GPU beside the running Qwen4 server, under a cgroup memory cap. This is the owner's
  exception for this tiny job only (`strategies/cutter/train.sh`: `systemd-run --scope -p MemoryMax=60G`). The job is
  registered for the memory watchdog and stops itself below 10 GB MemAvailable. tiny-it2 trained in 12 minutes.

## Results on the test split (text by text)

Every test text from the long pools (732) was cut by both writers. Each writer cut its own texts, and the other
writer's texts in a separate cross-labelling run (`$SOP_NLU_LOCAL_DATA/cutter/xtest/`). So each writer's cuts can serve as the
reference for the other, and for the tiny cutter. Neither reference is gold. Qwen4 alone is scored with its own
fallback: an invalid cut counts as one whole-text piece.

**Against DeepSeek's cuts** (722 texts):

| Cutter | valid as given | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) | exact cut 11-20 / 21-40 / 41+ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Qwen4 alone | 87.7% | 29.2% | 64.1% | 45.0% | 29.3% | **81.1%** | 51.8% / 25.8% / 13.0% |
| tiny-it1 (no pretraining, DeepSeek style) | 100% | 21.6% | 63.2% | 35.1% | 20.8% | 68.0% | 41.8% / 18.6% / 6.5% |
| tiny-it1p (pretrained) | 100% | 31.3% | 71.3% | 45.0% | 29.5% | 71.6% | 53.9% / 28.2% / 13.0% |
| **tiny-it2** | 100% | **37.8%** | **76.5%** | **53.9%** | **39.0%** | 76.9% | 63.1% / 35.0% / 14.1% |

**Against Qwen4's cuts** (638 texts with a valid Qwen4 cut):

| Cutter | valid as given | exact cut | boundary F1 | piece F1 | attach (all) | attach (found) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| DeepSeek alone | 99.2% | 31.7% | 70.0% | 49.1% | 38.5% | 81.8% |
| tiny-it1p, Qwen4 style | 100% | 24.3% | 62.2% | 37.3% | 22.6% | 66.9% |
| tiny-it2, Qwen4 style | 100% | 30.3% | 66.0% | 42.7% | 28.5% | 71.9% |
| tiny-it2, DeepSeek style | 100% | 27.9% | 63.3% | 40.0% | 26.7% | 73.2% |

What these say:

- **The two writers agree on only about 30% of whole cuts.** Much of the cut is style. One writer cuts at "and", the
  other keeps the clauses together. They differ on whether a participle phrase is a piece, and on where a list item
  ends. A model can therefore not score far above 30-40% exact against either writer. The style token helps a little
  (+2 to +3 points against the matching writer).
- **Pretraining is the largest single gain**: +10 points exact cut and +8 points boundary F1 on the same data. More
  data (iteration 2) adds another +6 and +5.
- **Qwen-level on the cut**: tiny-it2 ≥ Qwen4 on exact cut, boundary F1, piece F1 and attach (all). It is still below
  on attach (found): the attach head picks the wrong word more often than Qwen4 does.
- Hyperparameters tried and dropped: a larger model (width 256, 5 layers, 10 MB) was worse (18.8% exact) on the
  first data.

## End-to-end check: the 50 long rows of the qa-formaliser measure set

The 25 rows of 21-40 words and the 25 rows of 41+ words of `../2026-12-05-qa-formaliser/measure.jsonl` were run
through cut, attach, piece reading and the join of cut-then-read (no merging back, the same as max0 there). Every
circuit is valid (50/50 for every variant).

**Strict judge.** Fresh Claude Opus agents judged the circuits blind, with the method of
`../2026-12-05-cut-then-read/strict-judge` and the same rules and grades. Circuits were normalised, shuffled per row
and labelled; the key was kept apart (`strict-judge/*key.jsonl`). A circuit identical to one judged before (same text,
same normalised circuit) takes the earlier verdict (`strict-judge/*reused.jsonl`). Round 1 (4 judges) added a
calibration circuit: the Gemini cut + qa circuit judged earlier. This judge accepted it on 40 of 50 texts, against 38
of 50 by the earlier judge, and gave the same verdict on 44 of 50.

| Cut | Piece reader | 21-40 | 41+ | all 50 |
| --- | --- | ---: | ---: | ---: |
| tiny-it1 | brainVSS, mechanical pieces | 16% | 4% | 10% |
| tiny-it1 | brainVSS, standalone pieces | 20% | 4% | 12% |
| tiny-it1 | qa, Gemini | 44% | 16% | 30% |
| tiny-it1p | brainVSS, mechanical pieces | 28% | 4% | 16% |
| tiny-it1p | brainVSS, standalone pieces | 28% | 4% | 16% |
| tiny-it1p | qa, DeepSeek | 36% | 12% | 24% |
| **tiny-it2** | brainVSS, mechanical pieces | 44% | 8% | **26%** |
| **tiny-it2** | brainVSS, standalone pieces | 40% | 8% | **24%** |
| **tiny-it2** | qa, DeepSeek | 52% | 12% | **32%** |
| **Qwen4 alone** (10 of 50 cuts invalid → whole text) | brainVSS | 48% | 12% | **30%** |
| **Qwen4 alone** | qa, DeepSeek | 40% | 28% | **34%** |
| Gemini (earlier run, earlier judge) | brainVSS, max0 | 56% | 20% | 38% |
| Gemini (this judge, calibration) | qa, Gemini, max0 | 88% | 72% | 80% |

Gemini's qa calls ran out of quota during round 2, and the owner had said not to rely on Gemini. So from round 2 on,
qa-formaliser read the pieces with DeepSeek. DeepSeek is a much weaker qa reader than Gemini.

What the end-to-end numbers say:

- **The cut decided the early results; now the reader does.** With the same reader (brainVSS), the tiny cut went from
  10% (tiny-it1) to 16% (tiny-it1p) to 26% (tiny-it2); Qwen4's cut gives 30%. The rejections of tiny-it1 named the cut:
  a linking word ("to", "before", "Because", "such that", "on") left inside a piece and held as a modifier, a noun
  phrase split across pieces, code or quoted titles cut apart. The rejections of tiny-it2 + brainVSS are mostly
  brainVSS's own piece readings: "moves", "wet", "翻译", "Teach" read as nouns or modifiers, "were procured" and "is
  swarming" split, names and numbers split. Qwen4's cuts are invalid on 10 of 50 texts; those texts are read whole.
- On 41+ words everything stays low (8-12% with the tiny cut, 12-28% with Qwen4's): code, tables, formulas, lyrics
  and broken paragraphs.
- **The tiny cutter cuts finer than Qwen4**: 196-205 pieces against 158 on the 50 texts. Every extra piece is one
  more join, and a chance for brainVSS to misread a fragment.
- **Standalone forms change almost nothing yet.** Qwen4 wrote an edit for only 8-12 of about 200 pieces per run (it
  answers "same" for most pieces). One circuit went from rejected to accepted (m61, round 1), one from accepted to
  rejected (m51, round 4: the inserted "{the scene}" was wrong).

**Meaning check of the standalone forms** (blind strict check by this agent, owner request). Every edited piece of
the three end-to-end runs was compared with its text. The question: does the edited piece still say what the text
says?

| Run | Edited pieces | Meaning kept | Meaning changed |
| --- | ---: | ---: | ---: |
| tiny-it1 cut | 11 | 7 | 4 |
| tiny-it1p cut | 12 | 6 | 6 |
| tiny-it2 cut | 8 | 4 | 4 |
| all | 31 | 17 (55%) | 14 (45%) |

The changed ones:

- a wrong referent: "they inhabit" read as "[they -> the different biomes] inhabit" (m78); "cost $5 each" given the
  subject "a platter of Taco Salad" when the hamburgers cost $5 (m90);
- a determiner replaced: "[these -> the illegal means] properties" (m99);
- a subject invented: "{the scene} she and seven other girls…" (m51); "{he} tell" where the speaker tells (m88);
- a word from another piece copied in to cover a bad cut: "{sodium} hypochlorite" (m80).

The pieces that kept their meaning were mostly "it" → its noun ("[it -> the concept]", "[it -> the light]") and the
subject of a relative clause ("{the edges} would fit"). The other pieces (about 190 per run, written "same") keep the
original words and so their meaning. The standalone forms in the dataset are drafts.

**The standalone form at read time.** In this iteration Qwen4 writes it when a text is read (`e2e.mjs` →
`standalone.mjs writeForms`). The tiny model does not learn it yet. It could learn it later as **pointer moves**,
because the edits are copied from the text (`edits` in the dataset). For each piece, the model would decide per word
position whether to insert there, and whether to replace this word. For each edit, a pair of pointers would choose
the text span `copy: [i, j]` to copy, which is the same kind of head as the attach pointer. Only edits whose words
are found in the text can be learned this way. In iteration 1, 1,202 of the 19,604 short-text pieces have an edit.

## Speed

| Step | Time |
| --- | --- |
| Tiny cutter, CPU, 732 texts | 3.0 s, 4 ms per text (Python start-up 1.5 s) |
| brainVSS on CPU, about 200 pieces | 64-74 s |
| Qwen4 standalone forms at read time, 50 texts | about 1 min |
| Pretraining (GPU, beside Qwen4) | 4 min |
| Training tiny-it2 (GPU, beside Qwen4) | 12 min |

## What to improve next

1. **Fix the cut errors that the judge names.** Teach the model that a linking word right before a clause ("to",
   "before", "because", "such that", a preposition before a question-word clause) is a joint. This can be done by more
   examples, and by a decoding rule that prefers a joint over a piece word at a piece start. Also stop the cut from
   splitting noun phrases and quoted titles.
2. **Cut coarser for brainVSS.** Add merging back (cut-then-read's max20) to `e2e.mjs`. Alternatively, prefer the
   writer style that cuts less.
3. **Better data.** The two writers agree on about 30% of cuts. Either pick one style and relabel the other writer's
   texts in it, or let DeepSeek write all the long texts (98% valid against Qwen4's 87%). The 10,000 DeepSeek short
   texts finishing now go into iteration 3.
4. **Attach head.** Attach (found) is 77% against Qwen4's 81%. Try giving the attach pointer the predicted kind and
   joint, or a second decoding pass.
5. **Standalone forms.** Ask for edits only where the piece has no subject or a pronoun, and check the referent.
   About half of the current edits change the meaning.
6. **brainVSS on pieces.** With the cut close to Qwen4's level, brainVSS's own misreadings of real pieces are now the
   largest error. Training brainVSS on the pieces of this dataset (their circuits judged) is the next lever for
   cut + brainVSS.
7. **The real test** stays the strict end-to-end judge on the 50 long rows. tiny-it2 is 1-2 texts below Qwen4's own
   cut there, and above it on the cut measures.

## Files

| Path | Contents |
| --- | --- |
| `../../strategies/cutter/` | `pool.mjs`, `short-pool.mjs` (texts); `write.mjs` (a writer's cuts); `standalone.mjs` (forms, edit lists, mapping readings back); `build-dataset.mjs`; `pretrain-data.mjs`; `model.py` (pretrain, train, predict); `train.sh` (the memory-capped launcher); `score.mjs`, `test-refs.mjs` (test measures); `e2e.mjs` (end-to-end) |
| `e2e*/` | End-to-end cuts and readings of each variant |
| `strict-judge/` | Packets, keys, verdicts, the reused verdicts and the score scripts (`score.mjs` for round 1, `score-r.mjs <round> <readers>` for rounds 2-4) |
| `$SOP_NLU_LOCAL_DATA/cutter/` (not in git) | Pools, model answers and caches, checkpoints (`ckpt-it2/model.pt`, 5.4 MB), the memory log |
