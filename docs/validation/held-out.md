[Home](../README.md) › [Validating circuits](README.md) › Held-out measurement

# Held-out measurement

This page: why rVSS's numbers on the fresh samples were inflated by memorisation, how this was found, the honest
held-out numbers, and the rule that follows for every learned reader. Kind: Explanation.

## What went wrong

Since 2026-11-28 afternoon (owner's direction) rVSS trains on **every** annotated text of the dataset, with
spaCy's circuit as target where no judged label exists; the real measurement was to be a new random 1% sample of
the dataset per run. But a fresh sample is drawn *from the dataset*, so its texts were already in rVSS's training
set (as spaCy-written targets). A fresh sample is fresh for the judges, not for a reader that trained on every
text. In machine-learning terms the test set leaked into the training set
([data leakage](https://en.wikipedia.org/wiki/Leakage_(machine_learning))).

brainVSS was trained without the fresh-f texts from the start, which is how the difference showed: brainVSS's r0
reader, built on a19b's grouping, looked 9 points worse than a19b, and B1 noted that "every fresh-f text was in
a19b's training set".

## The check

The a19b recipe was repeated on the same data without the fresh-f texts (set `d19nf`): 2 epochs from scratch, then
one epoch per stage as a19b's chain was, about 8 epochs in all. After each epoch fresh f was decoded and measured
against the current labels ([brainVSS README](../../strategies/brainvss/README.md#the-honest-a19b-rvss-trained-without-the-fresh-f-texts-coordinators-request)).

**rVSS alone, exact** (webmeet / general):

| Model | Exact |
| --- | --- |
| a19b (saw the texts) | 81.4% / 79.9% |
| Held-out, epoch 2 | 63.9% / 70.4% |
| Held-out, epoch 4 | 67.4% / 71.4% |
| Held-out, epoch 6 | 67.6% / 72.1% |
| Held-out, epoch 8 | 67.4% / 72.3% |
| spaCy, for reference | 78.1% / 87.6% |

The curve flattens from epoch 4. More epochs of the same recipe do not close the gap: about **9 points (webmeet)
and 4 (general)** of a19b's figures came from having trained on the texts.

## The honest numbers, judged

Exact match undercounts (see [How a circuit is judged](judging-a-circuit.md#judged-against-exact)), so the held-out
rVSS (epoch 8) was judged on all of fresh f beside spaCy, a19b and brainVSS r0
([table.md](../../eval-results/2026-11-29-fresh-f-four-readers/table.md),
[analysis.md](../../eval-results/2026-11-29-fresh-f-four-readers/analysis.md)):

| Reader | GOAL all (webmeet / general) |
| --- | --- |
| spaCy | 93.1% (92.2% / 95.3%) |
| a19b (saw the texts) | 91.5% (92.0% / 90.0%) |
| rVSS held-out | 87.0% (86.6% / 88.1%) |
| brainVSS r0 | 87.0% (88.7% / 82.6%) |

So on texts it never saw, rVSS is about 5 points below its seen-text GOAL and about 6 below spaCy. The rejections
of the held-out rVSS are mostly L3 (187, words in the wrong wire or a wrong tie) and L1 (119, a clause wrong); the
topics most named are verb or auxiliary (85), clause missing or merged (69), clause form (61) and coordination (59).

## The rule that follows

- **A learned reader is measured only on texts held out of its training.** Stated in the journal as a protocol
  decision for the owner; the owner's answer is the [official benchmark](official-benchmark.md) on `syntax/eval/nlu/`, a set no
  reader is ever trained on.
- **Hold out from every learned part**, also choosers and verifiers: a verifier trained on a text's judged
  circuits, or a chooser tuned on them, has seen it. Every verifier number on [The verifiers](verifiers.md) uses a
  model that held the measured texts out.
- **Report both areas.** The webmeet and general results differ and must stay visible separately (Astra's review,
  [ASTRA-REVIEW.md](../../strategies/brainvss/ASTRA-REVIEW.md)).
- **Separate fresh texts from fresh constructions.** Webmeet has many messages made from templates; Astra advised a
  slice with whole template families held out, beside the random sample
  ([ASTRA-ADVICE.md](../../strategies/brainvss/e1/ASTRA-ADVICE.md), section 4).

## Numbers that are seen-data numbers

Read these with care; they come from readers that had trained on the texts:

| Number | Why |
| --- | --- |
| rVSS on fresh e, f | GOAL: a17 and a19b trained on every dataset text. |
| dev-B, dev-G | After sprint 4: trained on since 2026-11-28 16:00; a diagnostic of fit only. |
| Two readings 96.2% | Exact, made with a19b. |
| B3r oracle 96.7% | a19b's n-best on texts it saw. |

The held-out circuits are kept in `.local-data/brainvss/b3/rvss-nf.jsonl` (epoch 8, the end of the recipe fixed in
advance, not chosen on fresh f).

---

Next: [The official benchmark](official-benchmark.md) · Up: [Validating circuits](README.md)
