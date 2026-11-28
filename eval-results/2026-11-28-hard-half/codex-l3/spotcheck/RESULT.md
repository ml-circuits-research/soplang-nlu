# Blind Opus spot check of Codex corrections (2026-11-28)

200 Codex (gpt-6.2-sol) corrections drawn at random (seed `2026-11-28-codex-spot`) from the 6,148 valid pass-2
corrections of level 3 of the hard half. An Opus judge saw each message with the original circuit and Codex's
correction as A and B in random order (`items.jsonl`; the order is in `key.jsonl`, which the judge did not open) and
graded both by `tests/benchmark/syntax/rules.md` (`verdicts.jsonl`).

| Measure | Result |
| --- | --- |
| Codex correction acceptable (L8) | 200 of 200 |
| Original circuit acceptable (L8) | 37 of 200 |
| Both acceptable | 37 (Codex judged better on 21, same on 16) |
| Original acceptable, Codex not | 0 |
| Codex judged better / original better / same | 184 / 0 / 16 |

Codex added no error in this sample; where it replaced an acceptable circuit (37 of 200), its circuit was as good or better.
