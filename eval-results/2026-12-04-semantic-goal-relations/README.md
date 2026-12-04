[Home](../../README.md) › Evaluation results › Semantic goal: linking words become roles

# Semantic goal: no linking word is a key (2026-12-04)

Owner decision of 2026-12-04, about 21:45: a goal circuit does not keep a linking word as its own key (`for=`, `of=`,
`in=`, `until=`, …). Every link is a standard role of the schema; order and position become a fixed `relation` value
on the thing's wire. The form is in [form.md, settled case 23](../../docs/semantic-goal/form.md#settled-cases). This
folder holds the conversion of the stored rows of `webmeet-dataset/semantic-goal/` (train, seed, benchmark-1). Kind:
Report.

## What changed in the form

| Key | Meaning and example |
| --- | --- |
| `relation` | Order or position, on the thing's wire. Values: before, after, until, since, during, within, between, around, near, inside, outside, above, below, behind, across, along, against, beyond, toward, through (the owner's list plus `behind`, which the data needed). "Keep it until Friday": `time=$i1`, `@i1 … concept="friday" relation=until`. |
| `whole` | Partitive: "one of the actors" is `quantity=1 whole=$q1`. |
| `unit` | "8 ounces of milk" is `concept="milk" quantity=8 unit="ounce"`. |
| `rate` | Was `per`: "12 euros an hour" is `quantity=12 rate="hour"`. |
| `standard` | Was `than`: what a comparison is made against. |
| `concession` | "although", "despite", concessive "while". |
| `exception` | "except". |

"without" and "unless" give `polarity=negative` to the thing or the condition; "whether" is `theme` with
`polarity=asked`; an approximate number ("about 4000 words") is `quantity=4000 relation=around`. The checker reports a
linking word used as a key as `linking-word-key`.

## How the rows were converted

`tests/benchmark/semantic-goal/relations.mjs` (`collect`, then `apply`), deterministic except for the classifier step.

| Step | Rule |
| --- | --- |
| Relation words | after, before, until, during, throughout: `time` with their relation. A position word (within, between, around, near, beside, inside, outside, above, below, under, behind, across, along, against, beyond, past): `time` when the value says a time by the tables of `worlds/en.goal` (deictic time adverb, time determiner, clock value, ordinal date, year) or is a clause; otherwise the classifier gives the role (mostly `location`; "the difference between A and B" is `theme`) and the relation stays. A number with a unit was first taken as `time` (the owner's pattern); the Codex judge rejected distances made time that way ("within five miles", "a ten-mile radius"), so it went to the classifier too (second pass). toward: `destination`. No noun is listed. |
| One-role words | The `sure=` row of `worlds/en.goal/linking.sop` (a word with no conditional row): into/onto `destination`, out/off `source`, because `cause`, although/despite `concession`, except `exception`, than `standard`, per `rate`, unless `condition` + negative, whether `theme` + asked. |
| Words with several meanings | of, for, in, with, as, like, on, by, at, from, over, through, since, while, without, among, about, …: one role from a closed list of 24, chosen by DeepSeek (`vibe:deepseek-v4-1-flash-1017`, effort low, a guide with one example per role, 40 items per call: `classify-roles.mjs`). through, since, while, among add their relation when the role is time or location. |
| A value the role cannot hold | A number or `asked` under `property` or `unit` becomes `quantity` (or `theme` when the wire has one). |

A thing that carries the relation gets it on its own wire when only this key refers to it; otherwise (a shared thing,
a word, a number, an atom) a new `info` wire holds it as `theme`. Each occurrence is found by text (a hash of the row's
text, the wire's normal form with its things, the key and the value), so a goal and its copy inside another goal get
the same decision.

## Calibration of the classifier

On 988 linking words whose role the Codex writer had decided in the accepted sentence rows of
[2026-12-04-semantic-goal-train](../2026-12-04-semantic-goal-train/README.md) (automatic alignment, as in
`linking-roles.md`; "while" and "since" left out because the alignment finds the subject of their clause):

| Setting | Agreement with Codex |
| --- | --- |
| Effort low, with the role guide | 864 of 988, 87.4% |
| Effort high, with the role guide (stopped after 120 items) | 107 of 120, 89.2% |

By word (low): in 203/217, at 110/116, on 106/122, of 104/139, via 74/82, for 64/72, by 63/76, with 42/47, like 29/31,
through 28/34, over 20/21, as 6/13. Most frequent differences (Codex → DeepSeek): possessor → whole 12, manner →
instrument 8, destination → location 7, topic → theme 6, topic → cause 5. Above the 85% bar, so effort low with the
guide was applied to all items.

## Counts

| Measure | Count |
| --- | --- |
| Rows read (train 4,142, seed 26, benchmark-1 100) | 4,268 |
| Rows converted (column `converted`) | 2,873 (train 2,790, seed 8, benchmark-1 75) |
| Linking-word keys converted | 7,410 |
| … by the relation rule | 552 |
| … by a one-role rule | 929 |
| … by the DeepSeek classifier | 5,929 (4,738 distinct items) |
| Rows failing the form check after conversion | 0 (first pass: 8, a number under `property`/`unit`; fixed by the rule above) |
| Linking-word keys left | 0 |

New keys in the data: rate 646, whole 622, standard 430, unit 247, exception 53, concession 25; relation: after 202,
until 130, before 121, during 108, within 107, around 104, between 172 (wires), through 70, since 43, near 22, inside
15, against 14, toward 10, behind 7, across 5, beyond 3, along 3, above 1, below 1.

## Codex judge on a sample

200 converted train rows (321 goals), random with a fixed seed, judged by Codex (`judge.mjs`, gpt-6.2-sol, 30 rows per
call, 2 jobs) under the rules of this change (settled case 23):

| Measure | Now | Before conversion (same rows, earlier verdicts) |
| --- | --- | --- |
| Rows complete | 119 of 200 (59.5%) | 199 of 200 |
| Goals accepted | 218 of 321 (67.9%) | 321 of 321 (all, by construction of `train/`) |

The drop is mostly not the conversion. 181 of the 321 goals had been accepted under the rules of `2bd2b84`, before
the owner's settled cases 18 to 22; the judge now asks for them (a known thing as a `query` wire, `quantity=several`,
`focus`, `certainty`): of the 103 rejected goals, 55 are `missing` and 7 `type`, almost all of this kind, and the 57
goals the conversion did not touch are rejected at the same kind of rate (10 of 57, 18%). Rejections that concern the
conversion: 22 `role` and about 8 others that name a relation, a unit or a place, about 30 of the 264 converted goals
(11%). Examples: "fifty words" read as duration (manner meant), "two dollars per apple" as instrument, "the 72
computers" as whole of the subset turned the other way, "private" (a grouping variable) as time. By how the row was
converted: deepseek-role 105 of 179 rows complete, relation 32 of 65, rule-role 13 of 30 (a row can have several).
A first pass took a number with a unit as `time`; two of its rejections ("within five miles", "a ten-mile radius")
led to the change above, and the 6 rows it touched were judged again.

## Files

| File | Contents |
| --- | --- |
| `occurrences.jsonl` | Every linking-word key found, with the rule's decision (none: the classifier's). |
| `items.jsonl`, `answers.jsonl` | What the classifier saw, and its answers (`.log`: one line per call). |
| `calibration-items.jsonl`, `cal-low-guide.jsonl`, `cal-high-guide.jsonl` | Calibration items with Codex's role (`gold`), and the answers. |
| `converted.jsonl`, `failures.jsonl` | Each converted row with its goals before and after; rows failing the form check. |
| `sample-rows.jsonl`, `sample-verdicts-*.jsonl` | 200 converted train rows and the Codex judge's verdicts. |
| `run-classify.sh`, `run-judge.sh` | The two background runs. |

Running `store-train.mjs` again writes `train/` from the run folders without this conversion: run
`relations.mjs collect` and `apply` again after it (the answers are reused by text).
