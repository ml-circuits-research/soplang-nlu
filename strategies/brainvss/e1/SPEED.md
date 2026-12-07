# brainVSS E1: the cost of a training step, and exact speed-ups

This page records where the time and memory of one E1 training step go, and two changes that make the step cheaper
while keeping its numbers. A change counts as exact when it keeps the same numbers up to float rounding. It is a
Reference page (a measurement log), written 2026-11-30, and follows [RUN-PROTOCOL.md](RUN-PROTOCOL.md).

Short names used here:

| Name | Meaning |
| --- | --- |
| E1 | brainVSS's reader (the book's reader made recursive) |
| e1l-k4 | the starting model of the E1v2 stage (4 epochs with the stack parts) |
| records v6 | the training records of E1v2 (`prep.py --live --rp --mwire --parity2`) |
| stack parts | `--stack`: the gates also see the holder, the next wire below, the next two words and the route book's votes |
| votes | the stack parts' route-book votes: `route()` run 8 times per gate record (the incoming word tried as a word and as the opener of a nominal, relation or clause, in the top and in the holder) |
| gate record | a record whose decision is a gate (close, open, reopen, point); 58% of the records |
| saved for backward | the tensors autograd keeps for the backward pass, which grow with the batch |

## The long run as measured (GPU)

The run measured is e2-k5, from snapshot a7e1033. It uses a batch of 128 messages and takes 1.43 s per step, with
1,871 steps per epoch. The GPU is busy 96% of the time and holds 42 GB of memory. One CPU core is at 100%.

## Profile of one step (CPU)

The profile was made with `rootcause/profile_step.py profile`, under these conditions:

- CPU only: `CUDA_VISIBLE_DEVICES=""`, 4 threads;
- batches of 16 training messages, 3 fixed batches (seeded), mean of the second pass;
- records v6, the model as in training (`--holder --stack --rp --mwire`), initialised from e1l-k4.

The times are exclusive: `route` called from inside `stack_gates` is counted under the votes, not under
`stack_gates`. A mean batch has 1,262 records, of which 726 are gate records.

| Part | Time (s) | Saved for backward (MB) |
| --- | ---: | ---: |
| Backward pass | 1.749 | - |
| The votes (route x 8 inside stack_gates) | 0.481 | 1,097.5 |
| route on every record | 0.124 | 244.7 |
| stack_gates, the rest | 0.097 | 52.3 |
| resolve (the per-record contexts) | 0.090 | 45.7 |
| summary (the wire summaries of the stack parts) | 0.038 | 34.1 |
| child_kinds | 0.031 | 16.9 |
| kinds | 0.029 | 44.5 |
| pair memories G1, G2 | 0.022 | 11.4 |
| stack memories G3-G5 | 0.016 | 29.4 |
| cosine, the rest of the gates, the losses | 0.015 | 16.1 |
| compile_star (no gradient) | 0.014 | 0 |
| Optimiser | 0.010 | - |
| Data batching (Data.batch) | 0.0015 | - |
| **Step** | **2.716** | **1,592.6** |

By operation (torch.profiler, one step):

| Operation | Share of the time |
| --- | --- |
| complex matrix products (mm) | 30% |
| elementwise products | 13% |
| copies (mostly real to complex casts) | 10% |
| the backward of indexing (index_put into zeros) | 6% |
| divisions, abs, polar | the rest |

Reading:

1. The votes are 69% of the memory and about half the time once their backward pass is counted.
2. Batching costs nothing: 1.5 ms per 16 messages.
3. Why a batch of 128 needs 42 GB: the saved tensors are about 1.6 GB per 16 messages, so about 13 GB at 128. Each vote
   saves about 23 complex vectors of 1,024 numbers (8 KB each) per gate record. The rest of the 42 GB is the backward
   pass's transient tensors and the allocator's cache.
4. Many matrix products compute a complex product and then keep only its real part: Re(x·Y^H) for the attention of
   every memory, the key similarity and the kinds. Others mix complex stars with real weights cast to complex. Both
   cost twice the arithmetic they need.

## The changes (train.py flags, off by default)

| Flag | What it does | Commit |
| --- | --- | --- |
| `--fast-real` | every Re(x·Y^H) is one real matrix product on the interleaved real/imaginary views (`model.re_mm`), and every real-weighted mix of complex stars is one real product (`model.mix_mm`); in kinds, route, the memories (B1's `Mem` through `E1._mem`, `GateMem`), summary, child_kinds and resolve | 4e8c2f7 |
| `--fast-votes` | the 8 votes in one pass per destination (`E1.votes`). The distance stars, the path drawing, the beacon drawing and the vote weights' inputs are shared by the four types tried. The opener and pair memories score the four types in one product: the type moves from the query onto the memory's keys, since Re(u·T_tau·conj Q) = Re(u·conj(Q·conj T_tau)). The backward drawing is zero (no claim), as before | 4e8c2f7 |

Neither flag removes or approximates a part. `decode.py` does not use them; it has its own frozen memories. A model
trained with them reads exactly like one trained without.

## Speed and memory (CPU profile, the same batches)

| Code | Step (s) | Backward (s) | Forward (s) | Saved for backward (MB) | Speed-up |
| --- | ---: | ---: | ---: | ---: | ---: |
| old (flags off) | 2.716 | 1.749 | 0.956 | 1,592.6 | 1.00 |
| `--fast-real` | 2.487 | 1.546 | 0.933 | 1,544.0 | 1.09 |
| `--fast-votes` | 1.961 | 1.264 | 0.690 | 1,075.3 | 1.39 |
| both | 1.920 | 1.212 | 0.697 | 1,027.8 | **1.41** |

Memory: the saved tensors fall by 35%. If the GPU's 42 GB scales the same way, a batch of 128 needs about 27 GB, and a
batch of about 190 would fit in 40 GB. This is an estimate: on the first fast epoch, check `torch.cuda.max_memory_allocated`.
A larger batch also changes the training (a different run), and the GPU is already busy, so the gain to expect is the
speed-up, not a larger batch.

## Proof of exactness

| Check | Result |
| --- | --- |
| Loss parts on 3 fixed batches, flags off vs the old code | bit-identical |
| Loss parts on 3 fixed batches, both flags vs the old code | largest difference 2.4e-7 (`--fast-real` alone 3.3e-7, `--fast-votes` alone 8.9e-8); the test asked for 1e-5 |
| Gradients, both flags vs the old code (all parameters at once, relative) | 1.3e-5 |
| The float noise floor: the old code with every parameter moved by 1e-7 relative (one float32 rounding) | 5.5e-6 |
| Largest per-tensor gradient difference, both flags / noise floor | B.beta 0.49% / 0.11%: a scalar whose gradient is a sum with cancellation, the same tensors lead in both |
| Teacher-forced table of e2-base on the first 300 dev-split messages (CPU) | all 94 rows identical, mean per-wire cos identical |
| `node --test tests/brainvss-e1-parity.test.mjs` | passes |
| `parity_check.py --fast` (the records' side with both flags, the reader as decode.py) | 0 differences: fields, scores, legality, loop |

Tools:

```sh
P=strategies/brainvss/e1/rootcause/profile_step.py
python $P profile out.json --bs 16 [--fast-real --fast-votes]         # the time and memory table
python $P dump out.pt --bs 16 --nbatch 3 [--fast-real --fast-votes]    # loss parts and gradients on 3 fixed batches
python $P dump out.pt --bs 16 --nbatch 3 --jitter 1e-7                 # the float noise floor
python $P compare a.pt b.pt
python $P tf out.json --init <run> --limit 300 [flags]                # the teacher-forced table on the first dev records
```

`profile_step.py` loads the v6 dev records by default, which use about 0.5 GB. The proofs above used the v6 training
records (`--train $SOP_NLU_LOCAL_DATA/brainvss/e1/v6/train`), which use about 12 GB. Load those only when no long run is
training.

## How to switch

Use `e2.sh train` / `e2long.sh` with `TRAIN_ARGS="--fast-real --fast-votes"` (commit 1f04317, snapshot
`$SOP_NLU_LOCAL_DATA/brainvss/e1/snap-1f04317`). The flag is recorded in each run's manifest (`train_args`).

## Not done, possible next

- The votes still save about 0.6 GB per 16 messages. The phase normalisation v/|v| saves v, |v| and the clamp. A custom
  autograd function that saves only the output and |v| would cut this further, with the same math.
- `stack_gates` selects every context field of the gate records from full-batch tensors. Computing the stack fields
  of `resolve` only for the gate records would avoid the full-size zeros of the index backward (6% of the time).

## Learning-rate groups (train.py `--lr-phase`, `--lr-scalar`, `--pct-start`; PLATEAU.md)

rVSS trains its phase tables at peak learning rate 0.02 and its other parameters at 0.005, in two Adam groups, with
one OneCycle schedule whose peaks are the groups' rates and a warm-up fraction (pct_start) of 0.05
(`strategies/rvss/model/train.py`, `net.py` `phase_params` / `scalar_params`). E1 used one group at `--lr`. The flags
below give E1 the same split; unset, the code path is the old one.

| Flag | Default | Meaning |
| --- | --- | --- |
| `--lr-phase` | unset (= `--lr`) | peak learning rate of `E1.phase_params()` |
| `--lr-scalar` | unset (= `--lr`) | peak learning rate of `E1.scalar_params()` |
| `--pct-start` | unset (= `min(0.3, max(0.05, 3 / steps))`) | OneCycle warm-up fraction |

Setting either learning-rate flag makes two Adam groups, and OneCycle then takes `max_lr=[g['lr'] for g in
opt.param_groups]`, as rVSS does.

**Which tensor goes where** (the model of the runs: `--holder --stack --rp`). The rule is rVSS's: a tensor is a phase
table when the model reads it through `polar()` as angles. rVSS puts its situation memory's values `SV` (phases) in the
phase group, so B1's memory values `A.V`, `B.V`, `Lm.V`, which are phases too, go there as well. The gate memories' values
`G1.V` … `G5.V` are real gate numbers and go with the scalars.

| Group | Tensors | Numbers |
| --- | --- | ---: |
| phase (18 tensors) | kind stars `K`, `K2`, `KC`; path keys `thP`, `thPC`, `thT`; beacon keys `QB`; route-book memories (B1's `Mem`) keys and values `A.Q`, `A.V`, `B.Q`, `B.V`, `Lm.Q`, `Lm.V`; gate memories' keys `G1.Q` … `G5.Q`; with `--coord` `G6.Q`; with `--starread` the prototypes `SPr` | 3,281,920 |
| scalar (33 tensors) | temperatures `beta`, `beta_k`, `beta_k2`, `beta_c`, `beta_b`, `A/B/Lm.beta`, `G1…G5.beta`; window weights `lam`, `lamh`, `lamg`, `lam2`, `g2`; beacon weights `b`, `VB`; the vote weights `g`; gate memories' values `G1.V` … `G5.V`; the linear layers `gl`, `fl`, `gs` (and `pl`, `SW`, `su`, `sbeta` when their flags are on) | 25,614 |

**Proof that the default is unchanged** (CPU, `--threads 1`, 3 training steps of 16 messages from e2-k5 on the v6 dev
records used as training data, `--fast-real --fast-votes --valid-rules 1`, every loss part recorded at full precision
and a hash of the final parameters; `scratch harness` = train.main() with the evaluation skipped):

| Check | Result |
| --- | --- |
| new code, flags unset, against the commit before (7c7128f) | the 27 loss values and the final parameters bit-identical |
| new code, `--lr-phase 0.005 --lr-scalar 0.005 --pct-start 0.3` (two groups at the old rate and warm-up) | bit-identical to the single group |
| new code, `--lr-phase 0.02 --lr-scalar 0.005 --pct-start 0.05` | groups 18 / 33 tensors; learning rates per step [0.02, 0.005] → [8e-8, 2e-8], as rVSS's schedule |
| `node --test tests/brainvss-e1-parity.test.mjs` | passes |

With 4 threads the old code is not bit-reproducible from run to run on the CPU (the loss parts differ by up to 3e-7
after the first optimiser step, threaded reductions), so the comparison uses one thread.

rVSS's optimiser setup for E1 (from scratch, as rVSS's first stage): `--lr 0.02 --lr-phase 0.02 --lr-scalar 0.005
--pct-start 0.05` (`--lr` is then unused by the optimiser; it is set to the phase rate only so the manifest reads
plainly).

## GPU speed flags (2026-12-01, train.py, off by default)

Where the time of a GPU step likely goes (CPU profile of the v8a model, `--fast-real --fast-votes`, 16 messages): about
10,000 elementary operations per step whatever the batch, about 130 GFLOP of matrix products per 16 messages (about
1 TFLOP per step of 128, a few tens of ms at float32 on the GB10), and the rest elementwise work on complex
(records, 1,024) tensors: copies (real/complex casts, conj materialisation in the backward), products, divisions, abs,
polar, index backward. The GB10 shares about 273 GB/s of memory between the CPU and the GPU, so the step is most likely
bound by memory traffic of these unfused elementwise kernels, not by arithmetic. compile_star and child_kinds also make
one device sync per depth level (item and nonzero, about 50 per step).

| Flag | What it does | Exact |
| --- | --- | --- |
| `--amp-bf16` | the products of `model.re_mm` and `model.mix_mm` (the `--fast-real` products, the large ones) take bfloat16 inputs and return float32; everything else, the losses included, stays float32. Needs `--fast-real`. Explicit casts rather than `torch.autocast`, because autocast cannot hold complex tensors and its bfloat16 outputs would meet float32 tensors in index_copy / index_add | no (bfloat16 rounding) |
| `--tf32` | float32 matmuls on TF32 tensor cores (`torch.backends.cuda.matmul.allow_tf32`) | no |
| `--compile` | `torch.compile` (mode default, `dynamic=True`) of `kinds`, `resolve`, `route`, `votes`, `summary` and the gate memories' forward: fuses the elementwise chains, forward and backward. On this machine Inductor/Triton need the Python headers, which are not installed: set `C_INCLUDE_PATH` / `CPLUS_INCLUDE_PATH` to `$SOP_NLU_LOCAL_DATA/brainvss/e1/speed/pyinclude/python3.12:$SOP_NLU_LOCAL_DATA/brainvss/e1/speed/pyinclude` | up to float rounding |
| `--fast-levels` | the depth levels' row and wire indices of compile_star and child_kinds made on the host in `Data.batch` and copied once: no device sync per level | yes |

Checks (CPU, `--threads 1`, 3 steps of 16 messages from v7c-k14 on the v8 dev records): every flag off, model.pt
bit-identical to the commit before (5fee4c7); `--fast-levels` bit-identical too; `--amp-bf16`, `--compile` and all four
run, with the mean loss 0.43228 / 0.43254 / 0.43258 against 0.43254. The GPU benchmark is
`$SOP_NLU_LOCAL_DATA/brainvss/e1/speed/bench.sh` (out: `speed/out/results.md`).

Batch size and learning rate: `--bs` does not scale the learning rate. OneCycle's total steps are ceil(messages / bs) x
epochs, so a larger batch makes fewer steps (and a shorter warm-up, pct_start is a fraction) at the same peak rates. With
Adam the usual rule is the square root: at `--bs 256` pass `--lr-phase 0.0071 --lr-scalar 0.0028` (0.005 and 0.002 x
sqrt 2), at `--bs 512` `--lr-phase 0.01 --lr-scalar 0.004`; a larger batch is a different run and needs its own dev check.

## Reading (decode.py `--fast`, 2026-12-02)

The library strategy (`../worker.py`) and `decode.py` read one message at a time on one CPU thread. Profile of the
installed model (`v8a-ls-slim`) on long texts, before the change: about 50 ms per word greedy and about 1 s per word
with the beam of 3 readings (beam 8, n-best 8, branch 4).

**Where the time went.** Almost all of it was the model's memory products: every scored context reads the key and value
tables of the pair memories A, B (and Lm) and the gate memories G1-G5, about 2 MB each, and the stack gates' eight votes
call `route()` eight times, each reading A and B again. On this machine (GB10, aarch64, PyTorch with NVPL) the tables of
one context (about 20 MB) do not stay in the 16 MB cache, so each product streams its table from memory: about 0.4 ms per
product, and 64% of the greedy time was one function (`FastMem.forward`). Complex products and products with 2-8 rows
are several times slower here than a real one-row product (numpy's is 2-3 times faster than torch's for a few rows).
The beam scored every live hypothesis alone, one context per call, and 62% of its contexts were exact repeats (the same
context reached by different hypotheses, or the close gate and the open gate asked on the same state).

**The change** (`decode.py --fast`, `Reader(..., fast=True)`; off: the reading as before, bit for bit):

| Part | What it does |
| --- | --- |
| Real products | `FastMem` scores and mixes with real matrix products on the interleaved real/imaginary views (as `--fast-real`), tables laid out once per model, products by numpy |
| Votes in one call | `model.E1.batch_votes` (set by the reader only): `stack_gates`' eight `route()` calls as one call on the eight copies stacked; every operation of `route()` is per record |
| Hypotheses side by side | the moves are generators (`g_step_word`, `g_close`, `g_open`, `g_point`, `g_reopen`) that yield their model requests; `read()` runs the beam's hypotheses side by side (`drive_many`) and answers each round's requests in one `run()`. Each hypothesis keeps its own order of decisions, its pruning and its 200-step guard, so the search is the same; `step_word`, `do_close`, ... keep their old interface (`drive1`) |
| Context cache | within a message, a context equal to one already scored (SHA-256 of every field) takes that row's numbers |

The decisions and their order are unchanged; only float rounding differs (a row scored inside a batch, real instead
of complex products).

**Checked** against the code before the change (commit 61ddffe, the same model, the worker's settings), CPU:

| Set | Result |
| --- | --- |
| official sample, greedy, 1,600 messages | 1,600 identical moves; largest log-score difference 2.1e-5; the 2 messages with no reading the same |
| official sample, beam, first 300 messages | 300 identical n-best lists (1,590 readings, same moves, same order); largest log-score difference 6.9e-5 |
| long texts, greedy, 263 rows | 263 identical (the 25 with no reading the same); largest difference 3.9e-5 |
| long texts, beam, 33 rows (every 8th, 1,840 words) | 33 identical n-best lists (226 readings); largest difference 4.7e-5 |
| parity test (`tests/brainvss-e1-parity.test.mjs`, the old path through the new generator code) | pass |

**Speed** (one process, one thread, nothing else of ours running; 12 long rows, every 22nd, 8 to 260 words, 1,055
words in all; the worker's settings):

| Decode | Before | After | Faster |
| --- | ---: | ---: | ---: |
| greedy (1 reading) | 57.5 ms/word (61 s) | 34.8 ms/word (37 s) | 1.65x |
| beam (the n-best of 3 readings) | 984 ms/word (1,038 s) | 229 ms/word (242 s) | 4.3x |
| beam / greedy | 17x | 6.6x | |

3 readings run both decodes: 1,042 ms/word before, 264 ms/word after. For the official long-text part (263 rows,
17,684 words, one process): greedy about 17 min before and 10 min after; 3 readings about 5.1 h before and 1.3 h
after. The beam is still 6.6 times the greedy decode: its model calls now take about 60% of its time (rounds of about
8 contexts), the rest is Python (building contexts, hashing them, copying states). Greedy is bound by memory traffic
(one context per call, every table read from memory); more threads made it slower here.

**No finished reading.** 25 of the 263 long rows (and 2 of the 1,600 official messages) end with no reading: the
search reaches a dead end after the last word. Every one is an end-of-message state with no legal move, by the reader's
rules (`context.py` `close_gate`, `open_legal`), not a model score:

1. A wire holds two stars at a single-valued key (two subjects: a conjunct waiting for its coordination, as records v6
   allow). After the last word it cannot close until a coordination gathers them (`close_gate` returns None), but the
   coordination's gather gate may pick other stars; after three opens nothing is legal. The first long row ("They have
   not decided what functions the remote can have, but they have discussed ...") is this case: the clause of "can
   have" holds both "what functions" and "the remote" as subject, and the three coordinations gather the clause's
   relations (one of them a single star) instead.
   `--end-gather` (`Reader.dup_gather`, off by default) makes the coordination opened there gather those stars. The
   worker reads a message again with it only when the first reading ends with no reading, so every message that reads
   without it keeps its reading: 6 of the 25 long rows then read (4 with a valid circuit).
2. Stars held aside at the end that the wires opened after the last word cannot take (a relation opened to claim a star
   whose keys it does not allow stays empty, cannot close and has no legal open), or a wire left with a star held
   aside when the opens are used up (at most three opens before a word). 19 of the 25 long rows.

With 3 readings the beam finds a finished reading for 15 of those 19 (14 with a valid circuit), and the strategy takes
its readings from the n-best when the greedy reading fails; so 4 of the 263 long rows end with no reading at all, and 19
with 1 reading (greedy only).

The second kind needs a change of the end-of-message legality, which the training records share (`open_legal` writes
their masks), so it is left for a flagged change with its own parity check. The strategy does not crash on these: the
worker answers `{greedy: {error: 'RuntimeError: no finished reading'}}` and `analyse()` returns
`{analyses: [], error: ...}` when no reading has a circuit.
