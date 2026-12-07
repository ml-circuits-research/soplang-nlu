# Can rVSS gain from brainVSS's new data? The d21 build (2026-12-05, prepared, not trained)

The question from the owner: brainVSS (the trained vector-symbolic reader with the text star, `strategies/brainvss`)
now trains on more data than rVSS (the other trained vector-symbolic reader, `strategies/rvss`), mainly the judged
real-segment rows and the pieces cut from them. Can rVSS gain from the same data and become competitive?

This folder holds the answer so far: what each reader trained on, the CPU build of the rVSS set "d21" (the d20
recipe, only the data changes), the GPU command, and a judgement of the chances. Nothing was trained: the GPU was busy.

## Short names

| Name | What it is |
| --- | --- |
| rVSS d20 | The installed rVSS model `vsa2k2hmm-d20-e8` (since 2026-12-01): 8 epochs on set d20. |
| brainVSS c9, c11, c17ns | brainVSS models: c9 = before any real-segment rows; c11 = c9 + one epoch with 14k real-segment rows; c17ns = the installed one (c14 + one epoch with 64k real-segment and piece rows). |
| real-segment rows | Turns of real chats and prompts (gsm8k, oasst2, wildchat) cut into pieces, with judged circuits (`webmeet-dataset/syntax/train/general/real-segments/`). |
| piece rows | Clause pieces cut from those rows by the tiny cutter, their circuits cut out of the judged circuit by code (`real-segments-pieces/`). |
| distill24s | The E1 training export: the labelled rows of `webmeet-dataset/syntax/train/` with their moves (dataset 4d613c9). Every brainVSS build from v11 on starts with it. |
| d21r | The file prefix of the new rVSS set. "d21" alone was already taken by an older brainVSS export (`distill21s.jsonl`, `stations-d21.jsonl`), so the set's files carry "d21r"; the models are `vsa2k2hmm-d21*`. |
| v3 | The official benchmark v3 (`../2026-12-04-official-3/`): 1,600 NLU messages and 5,250 real pieces, judged per piece. |
| E1 dev rule | Texts whose sha1 starts with a number divisible by 100: brainVSS keeps them as its internal dev split, d20 left them out of rVSS training. |

## 1. What each reader trained on

The starting claim was that rVSS trained on ~165k messages of older data. That was true up to a19b (d19s: 245k rows,
165k of them spaCy circuits). **d20 already trained on 777,024 messages**, about the same labelled rows as brainVSS:

| | rVSS d20 | brainVSS c9 | brainVSS c17ns | rVSS d21 (this build) |
| --- | ---: | ---: | ---: | ---: |
| labelled syntactic/ rows | 777,024 (dataset a951fc3) | 799,377 (distill24s, dataset 4d613c9) | the same | 797,939 (distill24s) |
| real-segment and piece rows | 0 | 0 | 64,407, twice each | 64,225, once with loss weight 2 |
| training messages | 777,024 | 799,377 | 928,191 | 862,164 |
| words | 8.9 M | ~9.0 M | ~10.6 M (with copies) | 9.81 M |
| decisions (moves) | 21.3 M | | | 23.8 M |

So the new data for rVSS is two things:

1. **The real-segment and piece rows** (64k rows, 0.81 M words). This is the data that moved brainVSS on real text.
2. **Label repairs between dataset a951fc3 and 4d613c9**: of the texts both sets hold, 92,240 have other moves in
   distill24s than in d20 (repaired labels and the removed `attachment=ambiguous` atom), and 22,519 texts are new.

What the real-segment data did for brainVSS on v3:

| brainVSS | real-segment rows | NLU | real pieces |
| --- | --- | ---: | ---: |
| c9 | none | 90.2% | 59.9% |
| c11 | 14k | 90.2% | 65.9% |
| c13 | 33k | 90.8% | 67.1% |
| c17ns | 37k + 28k pieces | 91.0% | 70.6% |

## 2. rVSS against brainVSS today (existing measures)

| Measure (v3 unless said) | brainVSS c9 | brainVSS c17ns | rVSS d20 | spaCy |
| --- | ---: | ---: | ---: | ---: |
| NLU messages | 90.2% | 91.0% | 86.8% | 89.1% |
| real pieces | 59.9% | 70.6% | 60.1% | 82.3% |
| real pieces 21-40 words | 24.7% | 42.0% | 30.1% | 67.7% |
| real pieces 41+ words | 2.2% | 14.0% | 3.2% | 35.5% |
| NLU nvbench (111 chart and query requests) | | 84.7% | 53.2% | 68.5% |
| texts with no valid reading (NLU, pieces) | | 0, 7 | 3, 50 | 0, 3 |
| median CPU time per message (`../2026-12-03-speed-and-combination/`) | 161 ms greedy (c7) | | 56 ms | 144 ms |
| model on disk | 24 MB (c7) | 27.8 MB | 9.1 MB | 501 MB |

Strengths of rVSS: on real pieces, with no real-segment data, it equals brainVSS c9 (60.1% against 59.9%) and is
better on long pieces (30.1% against 24.7% at 21-40 words); it reads word stars directly (an earlier comparison, as reported by the
coordinator, found about half of brainVSS's wrong word keys); it is 3x faster and 3x smaller. On NLU it is level or better on
presto, magicbrush and smcalflow.

Weaknesses: NLU is 3.4 points under brainVSS c9 with almost the same training rows, so that gap is the
architecture, not the data. Most of it is one source: nvbench (chart and database requests with code-like words)
costs rVSS 35 messages against c17ns, 2.2 of the 4.2 points. rVSS also leaves more texts with no valid reading
(50 pieces against 7) and has no confidence score per circuit.

## 3. The d21 build (CPU, done)

`prepare.sh` (CPU only, at most 4 workers) runs `strategies/rvss/data/build-d21r.mjs`, then `model/prep.py`, then
the station step. It took about 18 minutes in all.

**Inputs.** `$SOP_NLU_LOCAL_DATA/rvss/model/distill24s.jsonl` (805,173 rows) and `$SOP_NLU_LOCAL_DATA/brainvss/e1/v16ns/real.jsonl`
(64,407 rows, origin `real-segment`): the two files brainVSS c17ns's training source is made of (distill24s + 2 x
real.jsonl). Both already carry moves from the same oracle. The move vocabulary is the one d20 has: 47 move kinds in
distill24s and 44 in the real rows, all also in d20. prep.py on 2,000 real rows reported nothing bad.

**Left out, by text** (`$SOP_NLU_LOCAL_DATA/rvss/at-d21r/build.json`):

| Reason | Rows |
| --- | ---: |
| E1 dev rule (as d20 did) | 5,796 |
| fresh-f texts (rVSS's dev split, d20f) | 0 (distill24s already lacks them) |
| a held-out text or one of its sentences: nlu/, locked dev and fresh-f, official-2, official-3, public prompts, real-segments dev | 143 |
| a text of the official benchmark folders (`$SOP_NLU_RUNS/*official*`, ARC included) | 45 |
| a qa-formaliser measure or dev row (whole or containing the row) | 140 |
| 5+ words contained in an evaluation text | 1,218 |

The check is the one `strategies/cutter/write-pieces.mjs` uses, which is stricter than the check of brainVSS's
record build. **1,386 of the left-out rows come from distill24s and 160 from the real rows**: brainVSS c17ns trained
on them. Most are short phrases that also occur inside a long evaluation text, so the effect on its scores is
probably small, but a fair comparison of the two readers would need brainVSS rebuilt without them too.

310 texts occur twice (a real row and a syntactic row, both kept as brainVSS kept them); 10 of them with other moves.

**Parts** (as in d20: a, b, c = the non-pick labels split by a hash of the text; p = the picks, the 25% sample d20
took; r = the real-segment and piece rows):

| Part | Messages | Words | Decisions | Arrays |
| --- | ---: | ---: | ---: | ---: |
| d21ra | 229,463 | 2.65 M | 6.45 M | 1.89 GB |
| d21rb | 229,032 | 2.65 M | 6.46 M | 1.89 GB |
| d21rc | 229,950 | 2.66 M | 6.47 M | 1.89 GB |
| d21rp | 109,494 | 1.04 M | 2.54 M | 0.73 GB |
| d21rr | 64,225 | 0.81 M | 1.93 M | 0.57 GB |
| **all** | **862,164** | **9.81 M** | **23.8 M (+12% on d20)** | **6.98 GB** |

74 messages failed prep.py's state machine ("bad", 0.01%; d20 had 51). prep.py took 48 s to 2.5 min per part, with
at most 8.5 GB of memory.

**Station posteriors.** `$SOP_NLU_LOCAL_DATA/rvss/model/stations-d21r.jsonl` (249 MB) holds exactly the 863,993 word
sequences d21r and the dev set d20f need, copied from the existing station files (all of the default model
`webmeet-2026-11-27`); none was missing. d20 loaded 1.13 M keys from three files.

**Trainer change.** `prep.py` and `train.py` know a ninth origin, `real-segment` (code 8, weight 1 unless
`--origin-weight` says otherwise). Old sets and old commands are unchanged.

**CPU check.** `train.py` on d21rr with `--dev d20f`, the station file and `--origin-weight real-segment=2`, one step
on the CPU: loads, prints the weight 2, finite loss, full dev pass; 58 s, 16.9 GB peak (mostly the station table).

## 4. The GPU command (not run)

```sh
cd /home/salboaie/work/sopworlds/soplang-nlu
$SOP_NLU_RUNS/2026-12-05-rvss-new-data/train-d21.sh ft     # quick: d20-e8 + 1 epoch on d21r      ~40 min
$SOP_NLU_RUNS/2026-12-05-rvss-new-data/train-d21.sh a      # the full d20 recipe on d21r         ~4 h 40 min
```

Every training inside goes through `tools/gpu-run.sh`. The core command is:

```sh
tools/gpu-run.sh /home/salboaie/nlp-venv/bin/python strategies/rvss/model/train.py \
  --data d21ra,d21rb,d21rc,d21rp,d21rr --dev d20f --dev-split fresh-f --k2 64 \
  --hmm $SOP_NLU_LOCAL_DATA/rvss/model/stations-d21r.jsonl --origin-weight real-segment=2 \
  [--epochs 2 --seed 1 | --init <previous> --epochs 1 --lr 0.005 --lr-scalar 0.002] --out $SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d21-e<k>
```

- **a** is the d20 recipe with only the data changed: 2 epochs from scratch, then 6 stages of 1 epoch, model of record
  `vsa2k2hmm-d21-e8`. **ft** is the cheap first look, the way brainVSS took in the same data (c14 + one epoch):
  `vsa2k2hmm-d21ft-e1`, from d20-e8.
- brainVSS repeated the real rows twice; here they appear once with loss weight 2: the same weight on average, 7%
  fewer words per epoch.
- **Time.** d20 took 1,717 s per epoch for 21.3 M decisions. d21r has 23.8 M: about 32 min per epoch, plus about
  1 min of loading per stage and 5 min for the closing by-decision pass. ft: about 40 min. a: 8 epochs, about 4 h 40 min.
- **Memory.** About 1.12x d20 on the device (d20: ~18 GB of tensors, ~45-50 GB of the shared memory in all), with a
  smaller station table on the host. It fits under gpu-run.sh's default cap (0.4 of the device) as d20 did. Run
  nothing else large beside it.
- Afterwards, read the model on v3 like d20 (reader rvss with `modelPath` set to the run folder; station posteriors are
  computed live). A short screen is not final: if ft does not gain, a still gets its full run.

## 5. Judgement of the chances

**On real text: good chances of a clear gain, likely to the level of brainVSS.** Reasons:

- With no real-segment data, the two readers are level on real pieces (rVSS d20 60.1%, brainVSS c9 59.9%), and rVSS
  is better on long pieces. The same 64k rows took brainVSS from 59.9% to 70.6%. Nothing in the rVSS design keeps it
  from learning the same constructions (subjectless clauses, imperatives, list items): they are moves it already has.
- The real rows are 7% of the words but carry weight 2, about 14% of the loss, the same share as in brainVSS.
- Expectation: real pieces in the mid to high 60s after ft, perhaps 68-71% after the full recipe. That is a guess
  from brainVSS's curve, not a measure.

**On NLU: small chance of closing the gap.** rVSS is 3.4 points under brainVSS c9 on almost the same rows, so the gap
is the model, not the data. The label repairs in distill24s may give a point; real-segment data gave brainVSS only
+0.8. Expectation: NLU about 87-88% against c17ns's 91.0%. nvbench alone (2.2 points) would need changes for
code-like words.

**Competitive overall?** On real pieces, probably yes; on NLU, probably 3 points behind. It would still be the
fastest and smallest trained reader (56 ms, 9 MB), and as a second reader for agreement it already raised brainVSS's
accepted first readings (`../2026-12-03-speed-and-combination/`). A d21 near brainVSS on real text would make that
combination stronger. The new real-text rows being generated tonight can go in as a sixth part (the same build with the new
`real.jsonl`, about 5 more minutes of CPU).

## 6. Result of ft (trained 2026-12-06, 06:41-07:17)

`train-d21.sh ft` ran after brainVSS c21 (model `$SOP_NLU_LOCAL_DATA/rvss/model/vsa2k2hmm-d21ft-e1`, not installed). Official v3
under the one-judge protocol, with the installed d20 judged the same way (`../2026-12-06-c20-c21/`):

| Measure | rVSS d20 (installed) | rVSS d21ft | brainVSS c19 (greedy) | spaCy |
| --- | ---: | ---: | ---: | ---: |
| NLU messages (1,600) | 90.3% | 91.4% | 95.1% | 92.1% |
| Real pieces (5,250) | 68.5% | 73.1% | 76.9% | 85.7% |
| Normal text (4,991) | 69.8% | 73.9% | 78.6% | 86.9% |
| Real pieces 21-40 words | 38.6% | 45.4% | 49.1% | 71.3% |

One epoch with the new data gives +4.6 points on real pieces and +1.2 on NLU, more than the guess in section 5 for real
text. 21 official texts get no valid reading. The full recipe (`a`, about 4 h 40 min) is the next step for rVSS.

## Files

| File | What |
| --- | --- |
| `prepare.sh` | CPU build: `build`, `prep`, `stations` (from soplang-nlu/) |
| `train-d21.sh` | GPU trainings `ft`, `a`, `both` (not run) |
| `../../strategies/rvss/data/build-d21r.mjs` | selection, evaluation check, parts |
| `$SOP_NLU_LOCAL_DATA/rvss/at-d21r/` | build.json (counts), the part files (jsonl), build and prep logs and times |
| `$SOP_NLU_LOCAL_DATA/rvss/model/d21r{a,b,c,p,r}.*`, `stations-d21r.jsonl` | the arrays and the station file train.py reads |
