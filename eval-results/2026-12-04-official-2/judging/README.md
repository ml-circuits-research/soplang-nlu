# Judging files of official benchmark v2, seed 2

| File | Contents |
| --- | --- |
| `verdicts.jsonl` | The verdicts the score uses: 4,673 circuits, all judged by Codex (`gpt-6.2-sol`) with the pinned rubric `af788036606f`. |
| `pending.jsonl` | The last packed list of circuits that waited for a verdict. The score reports zero pending. |
| `verdicts-claude-opus-low.jsonl` | 1,144 verdicts written by Claude Opus at low effort on 2026-12-04, before the owner set Codex as the only judge. The score does not read them. They are kept to measure agreement between the two judges. |

## Agreement between the two judges

Both judges read the same 1,144 circuits with the same rubric.

| Measure | Circuits |
| --- | ---: |
| Same accept or reject decision | 971 (84.9%) |
| Accepted by Opus low | 415 |
| Accepted by Codex | 336 |
| Accepted by Opus low, rejected by Codex | 126 |
| Rejected by Opus low, accepted by Codex | 47 |

Opus at low effort accepts more circuits than Codex. An earlier audit found Codex right in 20 of 25 arbitrated
disagreements with a lenient judge (`.local-data/judge-audit-sonnet/README.md`), so Codex stays the official judge.
