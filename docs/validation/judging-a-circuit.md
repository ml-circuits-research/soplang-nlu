[Home](../README.md) › [Validating circuits](README.md) › How a circuit is judged

# How a circuit is judged

This page: what a judge decides for one circuit, the levels L0-L10 and GOAL, why judged acceptance and exact match
differ, and how several acceptable circuits are kept as variants. Kind: Explanation.

## The question a judge answers

A judge reads one message and one circuit, with nothing that says who wrote it, and answers one question from
[rules.md](../../tests/benchmark/syntax/rules.md):

> Can the next layer continue from this circuit by completing it, or must it first undo a wrong statement?

If it can continue, the circuit is accepted (grade L8). If it must undo something, or if something the words give
is lost, the circuit is rejected with a grade L1 to L6 and a note that quotes the words. The full rule and the
settled cases are on [Judges and the judging rule](../evaluation/judging.md).

## Levels, in short

The exact definitions are on [Levels L0-L10 and GOAL](../evaluation/levels.md); in brief:

| Level | Meaning |
| --- | --- |
| L0 | No valid circuit (fails `validateSyntax`). |
| L1 | Rejected: a clause is wrong (form, verb, auxiliary, ellipsis). |
| L2 | Rejected: a content word held as discourse. |
| L3 | Rejected: words in the wrong wire or a wrong tie. |
| L4 | Rejected: states what the message does not say. |
| L5 | Rejected: a clause of the message is not written. |
| L6 | Rejected: something left untied inside a clause. |
| L7 | Unused. |
| L8 | Accepted, and no variant the message had before the run. |
| L9 | Equal to a variant the message had before the run; no judge needed. |
| L10 | Accepted in this run and different from every variant: another acceptable circuit. |

**GOAL** is the share of all messages at L8, L9 or L10. A message whose circuit still waits for a judge is not
counted, so GOAL can only rise while circuits wait. Grades as the four-readers run counts them:
[analysis.md](../../eval-results/2026-11-29-fresh-f-four-readers/analysis.md).

## Judged against exact

Two ways to score a reader, and they give very different numbers:

| Measure | What it counts |
| --- | --- |
| exact | The circuit's [core](../evaluation/normal-form.md) equals the label's core. One reference only. |
| GOAL | A judge accepts the circuit, or it equals any variant. Counts every acceptable circuit. |

On fresh sample f, the rVSS that never saw the texts was exact on 67.1% of webmeet messages and 72.3% of general
ones, but judged acceptable on 86.6% and 88.1% (Astra's review,
[ASTRA-REVIEW.md](../../strategies/brainvss/ASTRA-REVIEW.md); levels in
[table.md](../../eval-results/2026-11-29-fresh-f-four-readers/table.md)). Exact match is useful as a fast
development signal (no judge needed); GOAL is the score that counts, because a reader may write a different
circuit that is just as right. In B3r, 310 of the reranker's 443 "wrong" choices were circuits the registry
already held as accepted ([b3r/README.md](../../strategies/brainvss/b3r/README.md)).

## Variants: several acceptable circuits

Owner's decision [D15](../project/decisions.md#d15) (2026-11-29): a message may have up to three acceptable
circuits, stored in the same row of the syntactic CSV.

| Column | What it holds |
| --- | --- |
| `sop` | The primary label, with `source` and `accepted_by`. |
| `sop2` | A second acceptable circuit, optional, with `source2` and `accepted_by2`. |
| `sop3` | A third, optional, with `source3` and `accepted_by3`. |

- A reader is right on a message when its circuit equals **any** variant (L9).
- A circuit a judge accepts that differs from every variant is L10 and is **added** as a further variant while
  the row has fewer than three; a label a judge accepted is no longer replaced. A label settled only by agreement
  is replaced and stays as a variant.
- The six optional columns appear only in files that need them; `labels.variants(text)` in
  `tests/benchmark/syntax/lib.mjs` reads them. Rules in full:
  [tests/benchmark/syntax/README.md](../../tests/benchmark/syntax/README.md), section "The labels".
- A dry run of `backfill-variants.mjs` on the registry found 6,287 messages that would get 7,861 variants; the real
  backfill is a coordinator step, run when no other session writes labels (journal, 2026-11-29).

Before the decision the registry already showed how common this is: of 72,378 judged messages, the number of
accepted cores per message was 0 for 695, 1 for 65,771, 2 for 4,702, 3 for 711, 4 or more for 499.

## Readers may return 1-3 circuits

Owner's decision (2026-11-29): natural language is ambiguous, so a reader may return 2-3 circuits ordered by
preference; a message counts as read when one of them is acceptable, and asking the user is better than being
confidently wrong. Planned (journal): the strategy contract becomes 1-3 circuits with a confidence each, plus
"ask"; the table reports GOAL at top-1 and top-3, the mean number of readings and the ask rate; judges grade every
returned circuit, so extra readings cannot hide confident errors. The first rule of this kind is on
[The two-reading rule](two-readings.md).

## Pitfalls

- A GOAL from a run where the reader had trained on the texts is too high: see [Held-out measurement](held-out.md).
- Exact numbers against labels written by one model inherit that model's conventions. The held-out NLU labels are
  Codex's alone, so the [official benchmark](official-benchmark.md) scores by GOAL, not exact.

---

Next: [The judges](judges.md) · Up: [Validating circuits](README.md)
