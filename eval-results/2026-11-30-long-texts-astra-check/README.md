# Independent check of the held-out long-text labels (Codex Astra)

The 263 rows of `webmeet-dataset/syntax/eval/nlu/long-texts/` (the fixed long part of the official benchmark,
[docs/validation/official-benchmark.md](../../docs/validation/official-benchmark.md)) were written by Codex Sol
(`gpt-6.2-sol`) and judged by Sol itself. This check gives 60 of them to a judge of another model: Codex Astra
(`gpt-6.2-astra`), `judge-batch.mjs --mode full`, the same rules file (`tests/benchmark/syntax/rules.md`), 10 rows per
call. Nothing is published: the corrections are in `corrections.jsonl` for the coordinator to decide.

| Item | Value |
| --- | --- |
| Sample | 60 of the 258 labelled rows, seed "1", stratified by source (largest remainder, at least one row per source); within a source, the order of sha256("astra-check\0<seed>\0<text>") (`make-sample.mjs`, `sample.jsonl`) |
| Labels judged | the primary `sop` of each row (accepted_by: codex 60) |
| Calls | 6 calls of 10 rows, then 1 call for the 2 rows whose corrected circuit was not valid (`judging/part-1.verdicts.log`) |
| Result | **54 of 60 accepted (90%), 6 corrected (L3), 0 without a verdict** |

## By source and by length

| Source | Rows | Accepted | Corrected | No verdict |
| --- | ---: | ---: | ---: | ---: |
| ami | 25 | 24 | 1 | 0 |
| docci | 3 | 3 | 0 | 0 |
| dolly-15k | 5 | 5 | 0 | 0 |
| gutenberg | 12 | 9 | 3 | 0 |
| oasst2 | 2 | 2 | 0 | 0 |
| simple-wikipedia | 4 | 3 | 1 | 0 |
| wikibooks | 1 | 0 | 1 | 0 |
| wikinews | 2 | 2 | 0 | 0 |
| wikipedia | 6 | 6 | 0 | 0 |
| All | 60 | 54 | 6 | 0 | 

| Length | Rows | Accepted | Corrected | No verdict |
| --- | ---: | ---: | ---: | ---: |
| 40-99 words | 48 | 45 | 3 | 0 |
| 100-199 words | 8 | 7 | 1 | 0 |
| 200-299 words | 2 | 1 | 1 | 0 |
| 300-400 words | 2 | 1 | 1 | 0 |
| All | 60 | 54 | 6 | 0 |

## Corrections

| n | Source | Words | Grade | Note |
| ---: | --- | ---: | --- | --- |
| 11 | ami | 152 | L3 | In 'and the look to rely on the separate covers', the infinitival 'to' links 'the look' to 'rely', but the circuit starts that relation at 'disagreement'. |
| 35 | gutenberg | 270 | L3 | In 'but which, as illustrative also of the spirit of both armies, I may be permitted to recall in this connection', 'which' is the complement of 'recall', but the circuit places it on the relation to 'permitted'. |
| 41 | gutenberg | 75 | L3 | 'which might have remained' has 'which' as the subject of 'remained', but the circuit holds it only as a relation marker. |
| 44 | gutenberg | 89 | L3 | In 'tampered with by the witness' and 'were gaped at', the circuit makes 'with' and 'at' modifiers and loses their ties to 'evidences' and 'the lucky parties'. |
| 49 | simple-wikipedia | 58 | L3 | 'to only healthy children' places 'only' inside the nominal ending the relation, but the circuit makes it a modifier of 'limit'. |
| 52 | wikibooks | 396 | L3 | In 'Cool to room temperature (about 68°F/20°C)', 'about' qualifies the parenthetical temperature, but the circuit places it on the clause of 'Cool'. |

Main reasons: all six are L3 (a wrong attachment or role, nothing invented or lost as a whole word):
relative pronouns (`which`) held as relation markers instead of the subject or complement of their clause (2,
Gutenberg); stranded prepositions of passive verbs ("tampered with", "gaped at") written as modifiers (1); a
focus word or approximator ("only", "about") put on the clause instead of inside its nominal (2); one relation
started from the wrong head ("the look to rely") (1). Corrections come mostly from older prose (3 of 12 Gutenberg
rows) and from longer rows (3 of the 12 rows of 100 words or more, against 3 of 48 shorter ones). AMI transcripts,
Wikipedia, Dolly and Docci rows were accepted throughout.

## Files

| File | What |
| --- | --- |
| `make-sample.mjs`, `sample.jsonl` | how the 60 rows were drawn; the rows with their labels |
| `judging/part-1.csv` | what Astra read (n, text, sop) |
| `judging/part-1.verdicts.jsonl`, `.log`, `run.log` | Astra's verdicts (and corrected circuits), call sizes and times |
| `report.mjs`, `tables.md` | the counts above |
| `corrections.jsonl` | the 6 corrections: row id, text, label, Astra's circuit, note (not published) |
