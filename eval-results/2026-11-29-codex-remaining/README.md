# Codex on the unverified webmeet messages (2026-11-29)

After the calibration (`../2026-11-28-calibration/`), rule B labelled 51,231 agreement messages without a judge
(`ruleB-check.csv` + verdicts: a fresh random 300 judged by Codex, 295 accepted). The other 101,118 messages
(`part-a..d.csv`, columns n,text,sop,alt; sop = spaCy's circuit, alt = rVSS a19b's where it differs; lowest verifier score
first) were judged by Codex gpt-6.2-sol with `tests/benchmark/syntax/codex/judge-batch.mjs --mode full --rows 150`
(4 then 8 processes; the usage limit stopped it once at 41,497 rows; the owner reset it). Verdicts: `part-?.verdicts.jsonl`
(100,936 of 101,118 judged). Published to the dataset with `vibe/publish-opus.mjs --keep-judged` under the tags
2026-11-29-codex-remaining and 2026-11-29-codex-remaining-2. Work copies (half parts, publish folders, logs) are not kept.
