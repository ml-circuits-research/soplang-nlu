# Codex on the unverified webmeet messages (2026-11-29)

After the calibration (`../2026-11-28-calibration/`), rule B labelled 51,231 agreement messages without a judge
(`ruleB-check.csv` + verdicts: a fresh random 300 judged by Codex, 295 accepted). The other 101,118 messages
(`part-a..d.csv`, columns n,text,sop,alt; sop = spaCy's circuit, alt = rVSS a19b's where it differs; lowest verifier score
first) were judged by Codex gpt-6.2-sol with `tests/benchmark/syntax/codex/judge-batch.mjs --mode full --rows 150`
(4 then 8 processes; the usage limit stopped it once at 41,497 rows; the owner reset it). Verdicts: `part-?.verdicts.jsonl`
(100,936 of 101,118 judged). Published to the dataset with `vibe/publish-opus.mjs --keep-judged` under the tags
2026-11-29-codex-remaining and 2026-11-29-codex-remaining-2. Work copies (half parts, publish folders, logs) are not kept.

`not-imported-verdicts.jsonl` (2026-12-07; now `webmeet-dataset/legacy/overruled-verdicts/2026-11-29-codex-sol.jsonl`, kept out of the cache: Opus is the stronger judge): when the judgments moved into the verdict cache
(`webmeet-dataset/syntax/verdicts/`), the local work copies `publish/` and `publish2/` still held 108 Codex verdicts
that no other file kept; they were added to the cache. 44 more (85 lines; `publish2/` repeats `publish/`) disagree with
the Claude Opus verdict that counts for the same reading (runs `fresh-a`, `fresh-c`, `fresh-d`, `fresh-e`,
`benchmark-random`, `vss-fixed-sample`, `levels-*`): added to the cache they would count instead, being newer. They are
kept here, not in the cache, until the owner decides (`counting` = the verdict, run and judge that count now). The work
copies were then removed.
