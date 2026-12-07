[Home](../README.md) › [Validating circuits](README.md) › The judges

# The judges

This page: the three kinds of language-model judge used on 2026-11-28 and 2026-11-29 (Opus agents, Codex Sol,
Codex Astra), what each is used for, and the checks that measured how far each can be trusted. Kind: Explanation.

## Who judges what

Owner's decision (2026-11-29): Codex Sol is the bulk judge; Codex Astra is used for hard judgments and reviews;
Opus agents judge benchmark packets. All read the same rules,
[rules.md](../../tests/benchmark/syntax/rules.md).

| Judge | Use |
| --- | --- |
| Opus agents | `claude-opus-5-5`, one agent per packet; benchmark runs and the hardest messages. |
| Codex Sol | `gpt-6.2-sol`, medium effort, through the Codex CLI; bulk verdicts and corrections. |
| Codex Astra | `gpt-6.2-astra`; independent checks of Sol's labels, advice and reviews of experiments. |

## Opus agents

An agent reads `judging/RULES.md` and one packet (`packet-<k>.jsonl`) and writes `verdicts-<k>.jsonl`, plus
corrections for rejected circuits ([Judge a packet](../guides/judge-a-packet.md)). Examples of the two days:

- Hard half, level 4 (the 3,900 most suspicious messages): 26 packets; 1,341 spaCy circuits accepted, 2,405
  corrected by the judges (dataset commit `aef15262`).
- Fresh sample f: 17 packets, 2,723 circuits, 4 judges; 2,383 accepted
  ([rvss README](../../strategies/rvss/README.md), dataset commit `874a9875`).

## Codex Sol: verdict mode and full mode

`tests/benchmark/syntax/codex/judge-batch.mjs` sends the rules and the rows in **one call per batch** (no agent
steps); the rules come first and are identical in every call, so they can be cached. Every answer line is checked;
failed rows are asked once more.

| Mode | What it returns |
| --- | --- |
| `verdict` (default) | Accept or reject, a few words per row; 400 rows per call. A cheap first filter. |
| `full` | The verdict and, for a rejection, a corrected circuit that must pass `validateSyntax`. |

Use full mode with `--rows 150` (the setting of every run since 2026-11-28 evening). How to run it:
[Judge and write with Codex](../guides/codex-judge.md).

**How strict Sol is, against Opus** (hard pilot, commit `3aeb58a`): in verdict mode it caught 68 of Opus's 72
rejections, but also rejected 60 of the 166 circuits Opus accepted. Its acceptances are reliable (4 wrong of 110
in the same calibration, header of `codex/split.mjs`); its bare rejections are not. This is why full mode,
where a rejection must come with a valid correction, became the standard.

**Blind spot check of Sol's corrections** (2026-11-28,
[RESULT.md](../../eval-results/2026-11-28-hard-half/codex-l3/spotcheck/RESULT.md)): 200 corrections drawn at
random from the 6,148 valid corrections of level 3 of the hard half. An Opus judge saw the original circuit and
Codex's correction as A and B in random order, without the key.

| Measure | Result |
| --- | --- |
| Correction good | 200 of 200 |
| Original good | 37 of 200 |
| Codex better / same | 184 / 16 |
| Original better | 0 |

Owner's decision after it: one judge, no Opus second layer, for Codex's bulk work.

**A check that must stay.** The first version tested a correction only for being non-empty; 199 of 6,347
corrections were invalid and were not published (commit `a69fc2d`). Every correction is now checked with
`validateSyntax(text, sop).valid`.

## Codex Astra

- **Independent check of Sol's labels.** The 15,983 labels of the held-out `syntax/eval/nlu/` set were written and self-checked
  by Sol, which is not an independent measure (the self-check accepted 98.6%). Astra judged 300 random ones in two
  calls of 150 rows: **300 accepted** (`eval-results/2026-11-29-nlu-codex/astra-check.*`, commit `29f8060`).
- **Advice and review.** Astra advised on the brainVSS E1 reader
  ([ASTRA-ADVICE.md](../../strategies/brainvss/e1/ASTRA-ADVICE.md)) and reviewed the failed brainVSS experiments
  ([ASTRA-REVIEW.md](../../strategies/brainvss/ASTRA-REVIEW.md)); see [brainVSS: Astra](../brainvss/plan.md).

## Volumes judged by Codex

| Job | Result |
| --- | --- |
| Hard half, level 3 | Pass 1: 5,668 of 12,600 accepted; pass 2 (full): 585 accepted, 6,148 corrected. |
| Calibration sample | 3,002 spaCy circuits, 2,636 accepted (L8). |
| Rule B check | 300 random rule-B messages, 295 accepted. |
| Unverified webmeet | 100,936 of 101,118 judged. |
| Four-readers run | 795 new circuits: 383 accepted, 412 corrected. |
| syntax/eval/nlu/ labels | 15,987 written, 15,983 self-checked. |
| General calibration | 1,587 spaCy and 475 rVSS circuits. |

Sources: dataset commits `18eb032f`, `7c2317f3`, `f3c300cb`, `f46b44f5`, `bcc92175`, `d2d22c32`, `dd9a6ca5`;
[calibration](../../eval-results/2026-11-28-calibration/README.md);
[codex-remaining](../../eval-results/2026-11-29-codex-remaining/README.md).

## What is not known

- Sol and Opus were compared on one pilot and one spot check, both on webmeet messages. No such check exists yet
  for the general corpora.
- Astra's 300 of 300 bounds the error rate of the nlu labels only loosely: with 0 errors in n cases the one-sided
  95% upper bound is about 3/n (the [rule of three](https://en.wikipedia.org/wiki/Rule_of_three_(statistics))),
  here about 1%.
- How often two judges disagree on the same circuit bounds every GOAL: [Limits](../evaluation/validity.md).

---

Next: [The verifiers](verifiers.md) · Up: [Validating circuits](README.md)
