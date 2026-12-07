# brainVSS c19: a contextual word-role channel (2026-12-05)

The c17ns diagnosis (`../2026-12-05-c17ns-diagnosis/`) found that brainVSS decides a word's category without context.
The category comes from a per-word row (`--kind-lex`, `--lex`) and a 7-word window. As a result it confuses noun and verb
in place ("Susan orders", "seminal works"), finite and nonfinite verbs, and "is" + adjective. Those causes make up about 37%
of the rejected normal-text pieces. c19 adds a contextual input: a small tagger reads the whole message and gives each word
its role in the circuit. Nothing is removed. The static tables stay, and the new channel is added beside them.

## Result (official benchmark v3, packet r13: 518 new circuits judged by DeepSeek, about $0.40)

| Measure | c14 | c17ns (installed) | **c19** | spaCy |
| --- | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 90.5% | 91.0% | **91.6%** (1,465) | 89.1% |
| Real pieces, all (5,250) | 69.0% | 70.6% | **73.1%** (3,839) | 82.3% |
| Real pieces, normal text (4,991, `prose-filter.mjs`) | 69.8% | 71.2% | **74.7%** (3,726) | 83.6% |
| Real pieces, non-prose (259) | 52.9% | 58.3% | 43.6% (113) | 57.1% |
| 1-5 / 6-10 / 11-20 words | 86.5 / 80.2 / 65.8% | 84.8 / 82.6 / 67.7% | 90.2 / 81.1 / 71.7% | 88.2 / 85.5 / 84.5% |
| 21-40 / 41+ words | 38.7 / 14.0% | 42.0 / 14.0% | 46.0 / 15.1% | 67.7 / 35.5% |
| Real turns, every piece accepted (1,533) | 43.8% | 46.1% | **50.6%** | 64.5% |
| Rejected pieces L1 / L3 / L5 / L6 | 484 / 904 / 167 / 18 | 467 / 849 / 157 / 18 | 326 / 855 / 150 / 45 | |

- On normal text c19 gains +3.5 points over c17ns (+170 occurrences). The diagnosis estimated +5 to +6 for this fix.
  L1 rejections drop by 30% (467 to 326). L1 is the judge's grade for a wrong clause: its form, its verb, or the
  auxiliary/copula decision. That is the error the channel targets.
- NLU rises by 9 messages, so c19 is the best brainVSS on both parts.
- Non-prose loses 38 occurrences. The tagger learned prose and is confidently wrong on code, formulas and arrow notation.
  Non-prose is out of scope (owner decision 2026-12-05), but this is a regression to keep in mind.
- L6 rises from 18 to 45. L6 is the judge's grade for something left untied inside a clause, mostly in 11-20 word pieces.
  The next diagnosis should look at it.
- The gap to 95% on normal text is still about 20 points. Fixes 2 to 5 of the diagnosis (beam with reranker, more
  real-text weight, fixed phrases, cut of long pieces) remain.

Teacher-forced dev split of v16ns (5,796 messages), c17ns to c19: messages with every move right 68.0% to 68.2%, PLACE
99.09% to 99.17%, FORM 99.34% to 99.44%, dev loss 0.448 to 0.446. The gain shows on real text and hardly at all on the
in-distribution dev split.

## The tagger (`strategies/brainvss/ctxrole/`)

| Part | What |
| --- | --- |
| Input | The reader's own input: the words, and the gap atoms (the first 3 characters of the punctuation around each word, as in prep.py `gap_atom`). |
| Word representation | Lower-cased form (words seen 5+ times, 17k rows), letter-case shape, hashed character n-grams (3-5, prefixes, suffixes; 20,011 buckets), gap atoms before and after. |
| Encoder | 4-layer transformer, d=192, 8.7M parameters, 17.7 MB (float16). |
| Output per word (15 numbers) | Distribution over 14 roles plus the probability that the word starts a value. A role is the wire type and key of the value that holds the word (`nominal.head`, `nominal.dependent`, `relation.marker`, `relation.negation`, `clause.auxiliary`, `clause.negation`, `clause.modifier`, `clause.discourse`, `coordination.conjunction`). For a verb, the role also carries its clause form (`clause.verb.declarative`, `imperative`, `interrogative`, `nonfinite`; `fragment` never occurs). |
| Training data | `build-data.mjs`: all 1,123,154 messages of webmeet-dataset `syntactic/` with a valid circuit, including the judged real segments and the real-segment pieces (long-texts and real-turns-pending left out). Evaluation texts are excluded by normalised text, as pretrain-data.mjs and eval-texts.mjs exclude them: nlu/, official benchmarks, public prompts, ARC, benchmark folders, qa-formaliser measure/dev rows, near duplicates (102,600 rows). Check: 0 of the 5,250 pieces and 0 of the 1,600 NLU messages of v3 are in the data. |
| Folds | The fold of a text is sha1(normalised text) mod 2. Tagger f0 trains on fold 0 and f1 on fold 1 (4 epochs, about 7 min each on the GPU beside c18, under the owner's exception). Each brainVSS training message gets its channel from the tagger that never saw its text, so brainVSS learns how far to trust tags on unseen text. The reader and the dev records use f0. |

Held-out tag accuracy (the other fold, 5,000 messages per group; `tagger-f0-heldout.json`, `tagger-f1-heldout.json`):

| Held-out group | f0 role / start | f1 role / start |
| --- | ---: | ---: |
| syntactic pool (generated and dataset rows) | 97.9% / 99.5% | 98.0% / 99.5% |
| judged real segments | 94.8% / 97.8% | 94.6% / 97.5% |
| real-segment pieces | 94.9% / 97.9% | 94.7% / 98.1% |

The most frequent confusion is head and dependent inside a nominal.

On the rejected c17ns pieces of the diagnosis sample (`tagger-f0-c17ns-sample.json`, made by `sample-tags.mjs`): the
reference is the judge-accepted spaCy reading of the same text (100 of the 150 texts). Of 286 words where c17ns's role
differs from that reference, the tagger gives the reference role for 137 (47.9%). By cause: clause boundary / form 22 of
37 (59%), part of speech 42 of 99 (42%), fixed phrases 11 of 16, rare words 12 of 29, quotation 12 of 33. The reference is
noisy: on all words the tagger and c17ns agree with it about equally (87.9% / 87.7%). spaCy's reading often holds a whole
quoted passage as one head, and head/dependent conventions differ. On the noun/verb flips that the diagnosis names, the
tagger gets most of them right: "orders", "evaporates", "share", "posts", "AM", "is" (verb, not auxiliary), "spans",
"Industrial", "Case", "sorted", "'s". It still misses some: "works" (in "seminal works"), "slopes", "accounts", "Comment".

## How brainVSS reads the channel (`--ctx-role DIR`)

- `model.py`, `kinds()`: the first-level kind scores get `crole @ TRC` (15 x C) added before their softmax, so `--kind-attn`
  sees it too.
- `route()`: the word-key logits get `cr0 @ TRK[0] + cr1 @ TRK[1]`, for the incoming word (zero for a constellation) and
  the next word, as `--lex` adds its rows.
- TRC and TRK start at zero, so step 0 reads exactly as the init. They are created last in the constructor, so every
  other parameter gets the same random draws.
- `train.py` reads the channel from `<records>.ctxrole.npy`, written by `tagger.py annotate`. It checks that the eval
  channel was made by the same reader tagger.
- The tagger is saved inside `model.pt` (`ck['ctx_role']`), so the slim export carries it and the reader API is
  unchanged. `decode.py prepare` runs it on the words it reads, on the CPU, rounded to float16 as the records store it.
- Slim model: 45.5 MB in total.

Parity (train/read): `$SOP_NLU_LOCAL_DATA/brainvss/e1/parity/ctx/run.sh` checks dev200 with the v16 record flags, once with
c17ns as it is and once with the channel switched on (f0 saved in the model, TRC/TRK drawn non-zero, so pi moves by up to
0.6). Both runs give 0 field, 0 score, 0 legality and 0 loop differences, and the forced replay matches 200 of 200. The
fast reader (`--fast`, the worker's path) gives the same moves as the slow reader on 15 dev messages. The standing test
`tests/brainvss-e1-parity.test.mjs` has a second case for a `--ctx-role` model (default `runs/v16ns-ka-c19`).

## Run

| Item | Value |
| --- | --- |
| Run | `$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/v16ns-ka-c19`, snapshot `snap-56ba9b6` (commit 56ba9b6) |
| Recipe | The c17ns recipe: v16ns records (rebuilt; texts and vocabulary byte-identical to the originals), init v14-ka-c14, one epoch, the same flags, plus `--ctx-role $SOP_NLU_LOCAL_DATA/brainvss/ctxrole/f0`. |
| Commands | `$SOP_NLU_LOCAL_DATA/brainvss/e1/c19/train.sh` (training) and `c19/run.sh` (export, read, judge r13, score) |
| Slim model | `$SOP_NLU_LOCAL_DATA/brainvss/model/v16ns-ka-c19-slim` (not installed) |
| Tables | `../2026-12-04-official-3/results-brainvss-c14-brainvss-c17ns-brainvss-c19-spacy-lab.md` |
