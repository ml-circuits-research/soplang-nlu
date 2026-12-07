# Codex Astra on the brainVSS plateau (2026-11-30)

This page: Codex Astra's answer to [ASTRA-PLATEAU-QUESTION.md](ASTRA-PLATEAU-QUESTION.md) (why the close and open
decisions inside the text stopped improving after records v6), verbatim, followed by a section "Checked" where a Claude
agent checked its concrete claims against the code (`model.py`, `train.py`, `prep.py` at commit 3267abc) and the run
logs (`$SOP_NLU_LOCAL_DATA/brainvss/e1/runs/`). Kind: Explanation (a review). Asked with `codex exec -m gpt-6.2-astra -c
model_reasoning_effort=high --sandbox read-only --ephemeral`, the question on stdin, no file access.

## Astra's answer (verbatim)

### 1. Why the in-text gates have plateaued

My leading explanation is that v6 taught the reader decisions it previously handled incorrectly or never had to make, while giving it little extra signal for the hard choice inside a sentence. In 470 steps, end-of-message close errors fell from 2,719 to 3. In-text close errors were already 804 **before** v6 training. They were 833 at e2-k5 and 827 at e2-k6. I’m highly confident the large initial loss reduction measures a different achievement from learning better boundaries. The evidence for an OPEN plateau is weaker because you give aggregate OPEN accuracy but no corresponding in-text breakdown.

I’m moderately confident the remaining difficulty is deciding **whether the incoming word fits better if the current wire stays open or if it closes**. In `core()`, `G1(q1)` and `G2(q2)` retrieve votes from separate opener–incoming and previous-member–incoming memories. `G3` sees the stack, but through one bundled summary. The closest thing to a direct comparison is `gs` in `stack_gates()`. Its votes demonstrably help. Yet `best = log_softmax(lg).topk(2)...` measures confidence *among the legal keys at one destination*. With one legal key, `best` is zero and the margin hits its cap of 10 even if the combined route address matches that key poorly. The five per-drawing scores retain some evidence of fit, but they omit the match produced by the drawings’ **combined** vote. Diffuse G1/G2 attention identifies hard cases. It does not establish that sharpening attention would fix them.

Training is a credible contributor. `loss = sum(L.values())` gives each task’s separately weighted mean a coefficient of one. A few reopen-choice records can therefore contribute a whole batch loss term while thousands of common decisions share another. Their actual influence depends on their gradients. All terms can move the shared kinds, and gate losses can also move the route book through `gs`. Each new `Adam(...)` discards its moments, and each new `OneCycleLR(...)` takes the trained model back to peak LR about 94 steps into an epoch, or 24 steps into a screen. One LR also couples the update scales of phase tables, memory values, temperatures and linear weights. These are plausible reasons improvements fail to accumulate. The experiments do not yet identify which matters most.

I would put little weight on the top kind probability alone. The gates receive a mixture, and the gold-key-kind probe removed at most 44 of 824 errors under that probe. Likewise, the positive gate-gradient alignment makes `L['cos']` a weak first suspect, although it leaves interference on shared route and kind parameters open. The 85% grouping oracle establishes the value of correcting decisions across the older reader. It does not tell us which decisions the present gate can learn from its inputs.

### 2. What the comparisons and proxies establish

The parity work was worth doing. Replaying 98.9% of dev labels and matching the reader’s legal options removes a major source of uncertainty. The reasoning error would be to expect parity alone to improve an in-text decision whose error count barely changed when the old weights were first scored on v6.

Two comparisons change how I read the results.

- **The variants format different circuits correctly.** From e1l-k4 to e2-k6, label coordinations found rose from 58.5% to 70.8%, while full-dev grouping fell from 58.33% to 57.35%. Count messages fixed and broken on the *same* dev examples, split by whether the label contains coordination. That shows where the trade occurred. Coordination recall alone cannot show the cost of extra predicted coordinations.
- **Local errors and failed messages count different things.** From k5 to k6, in-text close errors fell by six while every-move-right fell by 56 messages. A message can contain several errors, some after the first divergence a free reader would encounter. Also, `step_word()` keeps both close and stay within `branch_lim`; even beam 1 can score later choices within the word. Use one fixed evaluator, free grouping as the primary measure, and the first grouping-relevant divergence per message to explain it. Keep teacher-forced counts for diagnosis.

I’m highly confident the quarter-epoch results justify deprioritizing the linear wire-star read. They are too narrow to establish a model-family ceiling. The lower-LR screen illustrates the problem particularly well. It gained 11 every-move-right messages over its control while making 20 more in-text close errors. One seed cannot settle that trade. Compare E1 and rVSS on fresh f only.

### 3. The single most informative next experiment

**Run a paired continuation from e2-k5 that changes only the restart policy.** Give both arms the same ordered v6 batches for three epochs, the same peak LR of 0.005, losses, batch size and initial weights. Start both with fresh Adam because the old moments were not saved. One arm reproduces the current epoch-by-epoch Adam and OneCycle resets. The other keeps one Adam and one OneCycle across all three epochs. Evaluate both at the same step counts, including the common endpoint. This tests the training policy as used and costs no architectural change.

Score full-dev free grouping first. Report paired message gains and losses, first in-text close/open divergences, and PLACE errors. Use a paired interval resampling **messages**, since closes within a message are dependent. Also score a fixed training subset at each checkpoint so changes in batch composition cannot masquerade as learning.

- If continuous training improves both grouping and in-text boundaries, adopt it. The result implicates the restart policy as a whole. It leaves open how much came from Adam’s moments versus the LR trajectory.
- If it improves fixed-training boundaries but dev stays flat, the model can fit more of these decisions. Investigate what distinguishes the held-out errors before adding capacity.
- If both arms improve similarly, more v6 exposure helped. If both remain flat on train and dev, move the gate’s decision features or training signal to the front of the queue.
- If local close accuracy improves while free grouping stays flat, inspect which first divergences disappeared and which replaced them. A lower close-error total alone would not justify adopting the change.

The scratch run is a good **lineage control**. A strong result would show that the architecture can do better when trained on v6 from the outset. Its different initialization, peak LR, exposure and staging mean it cannot isolate the effect of restarts. I would finish it.

### 4. Why PLACE errors rise while loss falls

There is no evidence here that **dev PLACE loss** fell. The reported 3.786 → 0.779 is total dev loss through the quarter epoch, when several newly required decisions improved sharply. `L['key']` itself averages weighted cross-entropy over `KEYREC`, whereas 438 → 540 counts unweighted wrong **PLACE** argmaxes. CHILD errors went from 493 to 197 over the same span. Even within PLACE alone, better probabilities on many tokens can lower mean cross-entropy while a few more close calls cross the wrong side of the decision boundary.

That explains how the numbers coexist. My leading explanation for the PLACE regression itself is that joint training moved shared kinds or route drawings to serve child placement and the new gate tasks. Confidence is moderate. The cheapest check is to rescore the **same PLACE rows** at all four checkpoints and report PLACE-only cross-entropy, gold-versus-best-other margin, and counts of right→wrong and wrong→right flips. Split by wire type and target key. That separates a broad degradation of the route book from a concentrated trade involving a few keys.

### 5. One gate change I would make

Give the close gate the **best legal match of the combined route address** for staying and for closing. `route()` already computes `sim = self._re(addr, self.R) / sqrt(D)` before masking and softmax. For each existing X and H trial in `stack_gates()`, retain the largest legal `sim`, with a validity indicator. Start with the existing holder context so the first test changes only the information read from the route book.

The cheapest test is a frozen e2-k5 checkpoint and a zero-initialized linear residual on the close logit. Fit on v6 training records. Give the control the existing vote features and the treatment those same features plus the combined-address matches. Compare paired in-text errors, particularly at nominal tops and single-legal-key destinations, then free grouping. A held-out gain would identify specific evidence the current gate discards. If the added values cannot beat the control, I would drop this change before paying for joint retraining.

### What we should not do

- Do not enlarge the pair memories again or force sharper kinds on the strength of attention statistics alone.
- Do not loosen `can_close()` to recover the nominal-head cases. The decode intervention already changed zero dev outputs.
- Do not choose checkpoints by total loss, every-move-right, or coordination recall alone when the target is free grouping.
- Do not copy rVSS’s learning rates or remove the cosine term on the assumption that either explains the gap. Test the known restart confound first.
## Checked

Claims checked against the code and the logs. "Holds" = verified; numbers are new where marked.

| Astra's claim | Check | Verdict |
| --- | --- | --- |
| The schedule restarts at peak LR about 94 steps into each epoch (24 into a screen) | `train.py` line 371: `pct_start=min(0.3, max(0.05, 3 / steps_total))` = 0.05 for 1,871 steps, so the peak comes at step 94 (24 of 470); `OneCycleLR` default `div_factor` 25 starts at 0.0002 and anneals to about 2e-8 | holds |
| Each run starts a fresh Adam (moments discarded) | `train.py` line 365 builds a new `Adam`; line 390 saves only `model.state_dict()`, never the optimiser | holds |
| One learning rate for phase tables, memory values, temperatures and linear weights | one `Adam(model.parameters(), lr=a.lr)`; rVSS uses two groups (phase tables 0.02, scalars 0.005) and one OneCycle over the whole run with pct_start 0.05 | holds |
| Gate losses can move the route book through `gs` | `stack_gates()` calls `self.route(d)` eight times without `detach`, and `gs` reads its outputs, so close/open/reopen/point losses reach `A`, `B`, `thP`, `g`, `beta`, `QB`, `VB` and the kinds, which also make the key logits | holds |
| Each loss part is a separately weighted mean with coefficient 1 (`loss = sum(L.values())`) | `losses()`: key, close, open, gather, reopen, point, pointc, form, cos, each `wmean` over its own records; a batch with a few REOPEN/POINTC records gives them a whole term (logged pointc swings 0.0000-0.1853, gather 0.0023-0.2483 batch to batch) | holds |
| With one legal key, the vote feature `best` is 0 and the margin is capped at 10, whatever the fit | `stack_gates()` lines 334-337: `log_softmax` over the legal keys, `topk(2)`, margin `.clamp(max=10)`; the second value is about -1e9 when one key is legal. New count from `prep.DOM`/`REFT`: for a **nominal** top, the incoming word tried as a relation opener has 1 legal key (`rel`), as a nominal or clause opener 0 (features zeroed); a relation top: nominal or clause opener 1 key (`to`); a coordination top: 1 key for a word, nominal, clause; the message level: 1 (`top`) for every opener. So in the commonest error case (a nominal on top, 797 of 1,002 first divergences), "attach a relation here" carries no fit number beyond the five per-drawing maxima, and in a clause holder only a margin against `conjunct` | holds, and matters for exactly the attachment case |
| The combined address's absolute match is discarded | `route()` computes `sim = Re(addr R^H)/sqrt(D)`; `stack_gates()` keeps only `log_softmax` of it (shift-invariant: the absolute level is lost) plus the per-drawing maxima `ds` | holds |
| Total dev loss fell, not PLACE loss; key loss mixes PLACE, CHILD, CLAIM, CONJ | `L['key']` is over `KEYREC` = PLACE, CHILD, CLAIM, CONJ; the 3.786 → 0.779 is the total. Logged training-batch key loss: e1l-k4 on v4 0.043, e2-k5 0.053 / 0.051, e2-k6 0.050 / 0.054 (first / second half): the key loss did **not** fall on v6, it is higher than on v4. CHILD errors fell 493 → 174 → 197 while PLACE rose 438 → 497 → 540 | holds; the training log adds that key loss itself rose, which fits Astra's shared-parameter trade |
| k5 → k6: in-text close errors −6 while every-move-right −56 | 833 → 827; 1,207 → 1,151; PLACE errors +43 over the same step, so the message loss is mostly keys | holds |
| The lower-LR screen gained 11 messages with 20 more in-text close errors | 1,209 vs 1,198; 852 vs 832 in-text close errors | holds |
| Even beam 1 can branch within a word | `step_word()` keeps both close and stay when within `branch_lim` (3 nats), pruned to 4 x beam | holds |

**What the logs add, against Astra's proposed experiment.** Training-batch accuracies (on messages each run sees once,
logged every 50 steps) are flat over every epoch and equal to dev: CLOSE 0.974 / 0.973 (first / second half of e2-k5)
and 0.974 / 0.971 (e2-k6) against dev 0.973; PLACE 0.9835 / 0.9835 and 0.983 / 0.983 against dev 0.983 / 0.982. There
is no train/dev gap and no within-epoch progress, so the model is not over-fitting and is not clearly gaining from
annealing either. This makes Astra's branch "both arms flat on train and dev → move the gate's decision features or
training signal to the front" the likely outcome of the restart experiment, and makes its section-5 change (the
combined address's absolute match for stay vs close, frozen-checkpoint linear-residual test) the cheaper and more
informative first step: it runs on a frozen e2-k5 without any retraining. The restart experiment is still worth
running (three epochs, two arms) because the from-scratch run alone cannot separate the restart policy from
initialisation and exposure, as Astra says. A cheap prior check of either: score the same fixed set of training
messages with e1l-k4, e2-k5 and e2-k6 (teacher forcing); if their in-text close errors on training messages equal
dev's, the gates cannot fit what they see, and the input features, not the schedule, are the limit.

**Not checked:** whether the PLACE regression concentrates on a few keys (Astra's per-row flip count needs a GPU or a
long CPU evaluation of three checkpoints); the seed-to-seed spread of every-move-right.

**Astra gave one design change, not two** (section 5): the combined route address's best legal match for the X and H
trials as extra gate inputs, with a validity bit.
