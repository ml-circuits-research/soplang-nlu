# Codex steps of the bulk labelling

One pass, no self-check (owner 2026-11-29). Judge steps: `judge-batch.mjs --mode full` on spaCy's circuit (alt = rVSS's
where it differs), lowest verifier score first; published with `publish-opus.mjs --keep-judged`. Write steps:
`write-batch.mjs` on messages the readers have not reached, only circuits that pass validateSyntax kept; published
with `publish-written.mjs` (source and accepted_by codex). Codex gpt-6.2-sol, medium effort. Process time = the sum of
the seconds of every call.

| Step | Kind | Rows | Judged or written | Accepted | Corrected | No valid answer | Calls | Process time | Wall time | Dataset commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | judge (scores 0.00004-0.9998, held back: agree >= 0.9) | 23,167 | 23,103 | 16,883 | 6,220 | 64 | 224 | 11.2 h (6 parallel) | 16:29-19:50 | see git log |
| 02 | judge (scores 0.00001-0.955) | 50,000 | 49,874 | 35,133 | 14,741 | 126 | 390 | 24.0 h (6 parallel) | 20:00-00:02 | f0b15800 |
