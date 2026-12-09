[Home](../../README.md) › [Results](../README.md) › Goal segmentation

# Goal segmentation: how many goals a turn holds (2026-12-09)

This page: why the semantic-goal rules reader (`strategies/goal-rules/`) splits a turn into too many or too few goals,
which general fixes were made, and what they changed on training data, on the fixed gold set and on three judged fresh
draws. Kind: Reference (measurement record).

**Short answer.** On judged training rows the rules disagree with the accepted goal count in about one turn in five.
The biggest causes are requests or questions joined in one sentence and read as one goal, parts of one goal read as
goals of their own, pasted text and code read as the user's own sentences, and lost reactions ("Nice!", "Thank you,
…"). Five fixes were made, each behind a switch. On the training check set the goal split improves from F1 61.3 to
62.3 (long texts 32.2 → 38.8). On the gold set it barely moves: **47.4 → 47.6**. On three fresh draws only 15 of 736
rows change; there the judge accepts **16 → 29** of the goals that differ, **8 rows better, 2 worse (p 0.11)**. Gold and
judge point the same way, so four of the fixes are **on by default**. The fifth (`segfragment`) is off: the gold lost a
little with it, and most of its new goals failed the judge on some wire.

## How it was measured

| Step | What |
| --- | --- |
| Development data | Training rows only: `webmeet-dataset/semantic-goal/train/{oasst2,wildchat,gsm8k}` whose goals were written by another writer than the rules (Codex, or the local Qwen with `complete=1`) and accepted by a judge. 1,628 rows. They were split by hash into **dev-a** (810 rows, 1,588 goals; used to find the errors and build the rules) and **dev-b** (818 rows, 1,660 goals; only used to check). Tool: `tests/benchmark/semantic-goal/goal-seg-dev.mjs` (`select`, `score`, `classify`). |
| Segmentation score | The gold-metrics matching (`gold-metrics.mjs`): a predicted goal matches a gold goal when the head word of the goal wire and the act family (request, statement, social, …) are the same. P = matched / predicted, R = matched / gold. A different head word ("thank" vs "thanks", "be" vs the noun) counts as one missing and one extra goal even when the split is right, so this F1 also holds head-word errors. |
| Gold | `gold-metrics.mjs` before and after, aggregate numbers only. The gold was never read example by example. |
| Judged check | Three new fresh 10% draws (seeds 418203957, 862019374, 150938276; 270 rows each, 736 distinct rows), read once by brainVSS `v24-ka-c24-slim`, then the rules with the switches off and on. Only the goals that differ were judged: pworker virtual model `judge` (`judge-differing.mjs`, rules `ce7ef15a1c83`), 17 requests, all answered by devin-swe2. A row is better when more of its differing goals are accepted with the switches on; p is the two-sided exact sign test over the rows that changed. |

## The error classes (dev-a, before the fixes)

158 of the 810 dev-a turns have a different goal count than the accepted reading. They were sorted by program, using
layout and function-word cues (the `classes` step), and then read by hand. The program's classes are rough. For
example, its "merged" class also holds word problems whose facts are joined by "while" or "which".

| Class (rows) | Example (training row) | What goes wrong |
| --- | --- | --- |
| Two requests or questions merged in one sentence (49) | "Can you describe the different interpretations of quantum mechanics, why they exist, and which are the most likely?": accepted 3 goals, rules 1 | Questions joined by "and" or a comma under one verb stay one goal; "I would like it to have a playful tone, and be optimized for SEO" loses the second constraint |
| A part of one goal read as its own goal (34) | "Docker run command - how to attach to all pipes?": the rules add a goal for "command" | Fragments and complement clauses ("how you arrived at your conclusion"), a second sentence that only repeats the request |
| Pasted text or a list read as the user's statements (15) | "A car is to a traffic light what the sun is to: A. a solar eclipse. B. a solar panel. …": every option became an `info` goal | Answer options labelled with letters, a text after "translate to chinese:" (colon with no space), an indented template |
| Quoted or inline material not an attachment (15) | "Is the right phrase \"handle with kit gloves\" or \"handle with kid gloves\"?": accepted 1 query + 2 attachments | Short quotations, formulas and code inside a sentence |
| A reaction or thanks before a request lost (14) | "Nice! But can you make it less cheesy …?": the "Nice!" goal is missing | A one-word piece with no thing is dropped; "Thank you," read by brainVSS as a fragment tied to the request is dropped |
| No goal at all (10) | "What if Sam made his own CLU?": no goal | "What if …" is read as a fragment "What" with an "if" clause, and a fragment with no thing is dropped; one crash ("Could you put in laymen terms …") |
| Word problems (10 by program, about 28 by hand) | "Mila makes $10 an hour while Agnes makes $15 an hour.": accepted 2 goals, rules 1 | Facts joined by "while", "whereas", a comma or ", which" |
| Code read as goals or cut in pieces (7) | "Optimize the clip … code :import os\nimport shutil …": one `task` goal per `import` line | Code without a fence, split at empty lines into many attachments |
| Discourse, greeting or address as an extra goal (4) | "Hi open assistant!": a `task` "open" | brainVSS reads "open" as a verb; "Like, …" read as an expressive |

In the gold, the short turns mostly have the right goal **count** (115 of 150). There, most errors are head words. The
long turns are where the count is wrong: the absolute count difference summed over the 75 long turns is 416. Short
turns give 67 and turns with context 33.

## The fixes

All of them are in `strategies/goal-rules/`, under the group switch `goalseg` (`SOP_GOAL_GOALSEG=on/off`) with one switch
each (`switches.mjs`). They name only layout, punctuation, function words and a few common verbs.

| Switch | What it does | Default |
| --- | --- | --- |
| `segmaterial` (`pieces.mjs`) | Pasted material. A colon with no space after it opens material ("english:Dear …", "code :import os"; also the full-width "："). A message whose lines are all indented alike loses that indentation first: a pasted template's instructions are no longer read as a code block. Code is found line by line (a line ending with `;` `{` `}`, a comment mark, an assignment, `import`/`from … import`): prose lines before or after it stay text, and blocks of code next to each other become one attachment. A long text (60 words or more, three sentences or more, no question) before a short closing instruction that opens with an editing verb ("Correct the grammar", "Translate it") is material. A lead that asks to comply ("follow these guidelines:") introduces rules to read, not material, and an instruction that ends with a colon points at what follows it, not at the block before it. A block that holds two or more questions is not material. The script rule (most lines "Name: …") keeps the lines before the script as the user's words. | on |
| `segcrash` (`linkscore.mjs`) | A linking word repaired by the rules ("put in …") has no slots of its own. The linking-role scorer read them and threw, and the whole clause was lost. | on |
| `segreaction` (`clauses.mjs`) | A clause made only of discourse words, tied to the clause after it ("Thank you, can you …?"), gives its expressive goal. | on |
| `segoptions` (`pieces.mjs`) | Answer options labelled with consecutive letters ("A. …", "b) …") are a list like numbered items. After a colon, the list is one attachment. | on |
| `segfragment` (`references.mjs`) | A fragment with no thing that holds a clause ("What if Sam made his own CLU?") is that clause's goal, asked when the piece asks; a piece of one word with no thing ("Nice!", "Funny.") is an expressive. | **off** |

Unit tests: `tests/goal-segmentation.test.mjs` (pieces with the switch on and off, the fragment goals, thanks before a
request).

## Results

### Training data (dev-a: rules built on it; dev-b: check only)

| Set | Before: P / R / F1 | After (default): P / R / F1 | Long texts F1 | Rows with a wrong goal count |
| --- | --- | --- | --- | --- |
| dev-a (810 rows) | 61.8 / 65.5 / 63.6 | 66.3 / 68.1 / **67.2** | 18.3 → 48.3 | 158 → 145 |
| dev-b (818 rows) | 59.7 / 63.0 / 61.3 | 60.5 / 64.2 / **62.3** | 32.2 → 38.8 | 168 → 164 |

The gain on dev-b is a third of that on dev-a. Part of the dev-a gain is fitted to the rows the rules were built on.

### Gold (300 turns, 1,040 goals; aggregate only)

| Version | Predicted goals | Segmentation P / R / F1 | Missing / extra / merged / split | Exact goals |
| --- | --- | --- | --- | --- |
| Before (HEAD 6d3acc6 = switches off) | 1,122 | 45.7 / 49.3 / 47.4 | 527 / 609 / 175 / 137 | 6.9% |
| All five switches on | 1,134 | 45.5 / 49.6 / 47.5 | 524 / 618 / 176 / 138 | 6.9% |
| **Default (all but segfragment)** | 1,129 | 45.7 / 49.6 / **47.6** | 524 / 613 / 176 / 136 | 6.9% |
| segfragment alone | — | 45.5 / 49.3 / 47.3 | 527 / 614 / 175 / 139 | — |
| segmaterial alone | — | 45.7 / 49.6 / 47.6 | 524 / 613 / 176 / 136 | — |

Act type, frame roles, linking roles, references and links are unchanged (within 0.1). The gold's long turns hold other
kinds of text than the fixes cover. The absolute count difference on its long turns stays at about 416.

### Judged fresh draws (736 distinct rows)

"Links counted": a goal differs when anything in it differs, including its `given`/`depends` links. "Links ignored"
(new option `--links ignore` of `judge-differing.mjs compare`): a goal differs only when its own wires differ. When a
new statement comes before a request, the request gets one more `given` link. The judge then saw that request again and
sometimes rejected a wire it had accepted in the other version ("refine … manner=elegantly": accepted, then rejected for
an unrelated wire). That measures the judge's variance, not the change. "Goal verdict" is the judge's line for the goal
as a whole: one goal of the input, not merged, split or none. That line is the part of the verdict that is about
segmentation itself.

| Version | Rows that differ | Accepted off → on (links counted) | Rows better / worse, p | Accepted, links ignored | Rows better / worse, p | Goal verdict ok, rows better / worse, p |
| --- | ---: | --- | --- | --- | --- | --- |
| All five switches | 29 | 26 → 39 | 10 / 4, p 0.18 | 14 → 30 | 12 / 2, p 0.013 | 22 → 57 goals, 23 / 4, p 0.0003 |
| **Default (all but segfragment)** | 15 | **16 → 29** | **8 / 2, p 0.11** | 14 → 26 | 8 / 2, p 0.11 | 21 → 42 goals, 10 / 3, p 0.09 |
| segfragment alone | 14 | 10 → 10 | 2 / 2, p 1 | 0 → 4 | 4 / 0, p 0.13 | 1 → 15 goals, 13 / 1, p 0.002 |
| segmaterial alone | 12 | 16 → 28 | 7 / 2, p 0.18 | 14 → 25 | 7 / 2, p 0.18 | 21 → 38 goals, 7 / 3, p 0.34 |
| segcrash alone | 3 | 0 → 1 | 1 / 0 | — | — | 0 → 4 goals |

segreaction and segoptions changed no fresh row. The new goals often fail on a wire: a role, a reference or a missing
modality. Counting rejected goals against a version (accepted minus rejected per row), the default gives 6 rows better
and 6 worse. More goals expose more wires to judge. The segmentation itself is right far more often than not.

Differing goals read by hand (fresh rows):

| Text | Off | On | Judge |
| --- | --- | --- | --- |
| "Cold Method Watermelon Syrup Recipe … Ingredients\n\n400g fresh watermelon flesh …" | an `info` goal "granulate" made of the ingredient list | the list is one attachment | rejected (merged) → accepted |
| "Generate a short video script featuring one profound saying of Lord Krishna … Output Format: …" (indented) | the whole request one attachment | `task` generate, `constraint` include, the output format as an attachment | rejected (no text handed over) → 2 of 4 accepted |
| "\"So, as a goodwill gesture, yesterday I shipped a replacement …\" … check the grammar" | five `info` goals from the quoted letter, all rejected | the letter is one attachment | accepted |
| "Incorrect. The answer is: we're currently orbiting one." (segfragment) | no goal for "Incorrect." | `expressive` "incorrect" | accepted |
| "You are a seasoned content strategy expert … - **Platform-Specific Strategy:** …" | five list blocks as attachments | the bold labels as `query` goals, the items as attachments | both accepted, the split is worse |

## Default decision

Gold (47.4 → 47.6) and the judged draws (16 → 29, rows 8 / 2) agree in direction for `segmaterial`, `segcrash`,
`segreaction` and `segoptions`, so these are **on by default**. Neither gain is significant on its own. The fixes touch
few fresh rows (15 of 736). `segfragment` stays **off**. The gold lost 0.1 with it: its 5 new goals are not in the gold
(the gold's head words for "What if …" differ). The judge accepted 4 of its 15 new goals. It judged 14 of them as
single goals, so the split is right but the wires of those goals are not good enough yet.

## What is left

| Item | Note |
| --- | --- |
| Questions and requests joined in one sentence | The largest training class (49 rows). Coordinated questions under one verb ("describe X, why they exist, and which …") would need the syntax coordination of clauses under one verb read as several goals: a rule over the syntax circuit, not the layout. |
| Word problems | Facts joined by "while", "whereas", ", which": one goal each in the accepted readings. |
| Head words | Most short gold turns have the right count and the wrong head word ("thank" vs "thanks", "be" vs the noun of the copula, phrasal verbs "come-up" vs "come-up-with"). The segmentation F1 counts these as missing and extra goals. |
| Long gold turns | The count error on long gold turns did not move (about 416 over 75 turns). The fixed classes are rare there. Long training rows with complete judged readings are few (54 in dev-a and dev-b). More would let the long texts be studied without the gold. |
| segfragment | Its splits are right by the judge's goal verdict (13 rows / 1). It can be turned on once the wires of these new goals ("What if X": `mood=hypothetical` on the clause; the reaction word as `expressive`) are written as the gold writes them. |
| Judge variance | `--links ignore` should be the default comparison for changes that add or remove goals. |

## Step 2: several goals inside one sentence

The first step left two classes open: several requests or questions in one sentence read as one goal, and word problems whose stated facts sit in one sentence. Same method: rules developed on dev-a, checked on dev-b, gold in aggregate only, 3 new fresh draws judged (seeds 503118274, 771920463, 290447615; 733 distinct rows).

### What the merged rows are

Looking at the dev-a rows with fewer predicted goals than labelled (one sentence, not a word problem), the "merged" class is mixed. Only a few rows are asked things joined under one verb ("Will you explain to me what commodity hardware is, and how that offers better performance …?", "Can you describe the different interpretations …, why they exist, and which are the most likely?", 3 rows). The rest are label conventions or other cases: describing words joined under "Be" ("Be sarcastic and confident": the labels give one goal per word), comma splices ("I like Python's syntax, which of the languages … are the most similar?"), quoted material as an attachment, head-word differences. Word problems (19 rows on dev-a with fewer goals) have facts joined by "while"/"whereas", relative clauses after a comma (", which can fit 200 pairs of jeans", ", who pays $50"), "if" + a fact before the question, and participle phrases ("each weighing 5 ounces").

### Switches (group goalseg2, `SOP_GOAL_GOALSEG2=on/off`)

| Switch | What it does |
| --- | --- |
| segcoord | Clauses joined by "and" under one request or question verb, each asking (a question word among its modifiers or the heads of its subject and complements), give one goal each: the verb is repeated with one asked thing as its theme. |
| segfacts | A statement joined to another by "while"/"whereas", and a relative clause after a comma (", which …", ", who …"), is a statement goal of its own; the thing becomes its subject when it has none. |
| segif | "if" + a plain fact (no modal, not "were"/"had") before a "how many"/"how much" question is a statement goal of its own, given to the question. |

All three only look at function words ("and", "while", "whereas", "which", "who", "if", question words, "how many") and the syntax tree.

### Results

| Measure | off | segcoord | segfacts | segif |
| --- | --- | --- | --- | --- |
| dev-a segmentation F1 | 67.2 | 67.2 | 67.3 | 66.9 |
| dev-b segmentation F1 | 62.3 | 62.3 | 62.3 | 61.8 |
| gold segmentation F1 | 47.6 | 47.6 | 47.6 (one more goal, unmatched) | 47.6 |
| fresh draws: rows changed | | 1 | 6 | 0 |
| judged: goals accepted among the differing goals (off -> on) | | 1 -> 0 | 2 -> 8 | |
| judged rows better / worse (sign test p) | | 0 / 1 | 4 / 0 (0.125) | |

The judged numbers are the same with `--links ignore`. With all three on: 3 -> 8 accepted, rows 4 / 1 (p 0.375); by the judge's goal-level verdict (is this one goal of the turn) 10 -> 20 goals right, rows 7 / 0 (p 0.016).

segif loses on both dev halves because the labels mostly keep the "if" fact inside the question as its condition (for example "If Randy got 16 votes, how many did Eliot get?": one goal in the label), although some labels split it. The fresh draws hold no such question, so the judge could not decide it.

segcoord's first version also split "that" clauses ("Please mention that I'm a hard worker and I'm in love with mathematics"); the check for a question word removed those. On the fresh draws it changed one row ("justify why … and how …"), and the judge rejected both new goals.

Defaults: segfacts on; segcoord and segif off. Gold does not move and the judged draws favour segfacts (4 / 0), with dev-a slightly up.

### Examples (fresh draws)

| Text | Change | Verdict |
| --- | --- | --- |
| "WhatsApp is generally considered secure due to its end-to-end encryption, which means that …" | the relative clause and the "while" clause become their own statements | 2 new goals accepted |
| "Commander, who knows? Maybe she'll end up in command … - while you still are Number One …" | "while you still are Number One" split off as a constraint | rejected (the "while" here is time, and the clause was typed wrongly) |

### Open

| Item | Note |
| --- | --- |
| Few cases in fresh text | The two classes are rare in the fresh draws (7 of 733 rows changed); the judged evidence is small. |
| "while" of time | "while I finish my last semester" is time, not a second fact; segfacts splits both. |
| Conventions | Describing words joined under "Be", the "if" fact of word problems: the labels do not agree among themselves; a decision on the convention should come before more rules. |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/pieces.mjs`, `clauses.mjs`, `references.mjs`, `linkscore.mjs`, `switches.mjs` | the fixes and their switches |
| `tests/benchmark/semantic-goal/goal-seg-dev.mjs` | the development set (select, score, classify) |
| `tests/benchmark/semantic-goal/judge-differing.mjs` | `compare`: rejected counts, accepted minus rejected (`pNet`), `--links ignore`, `--all yes` |
| `tests/goal-segmentation.test.mjs` | unit tests |
| `local-data/soplang-nlu/semantic-goal/goal-seg/run-draw2.sh`, `seg2-dev.txt`, `judged/req2/`, `judged/union.s2*.jsonl` | step 2: draws, dev scores, judge requests and answers |
| `local-data/soplang-nlu/semantic-goal/gold/metrics/seg2*.json` | step 2 gold metrics |
| `$SOP_NLU_RUNS/2026-12-09-goalseg2-semantic-goal-official-fresh-s<seed>/goalseg2/` | step 2 readings `baseline.{off,on,segcoord,segfacts,segif}.jsonl` |
| `local-data/soplang-nlu/semantic-goal/goal-seg/` | `dev-{a,b}.csv` and syntax readings `syn-{a,b}/`, baselines per version, `run-draw.sh`, `per-switch.sh`, `judged/` (requests, answers, `verdicts-store/`, `union.*.jsonl`), `tools/` |
| `local-data/soplang-nlu/semantic-goal/gold/metrics/head-34c4ed5-goalseg-{off,on,final}.json` | gold metrics |
| `$SOP_NLU_RUNS/2026-12-09-goalseg-semantic-goal-official-fresh-s<seed>/goalseg/` | readings `baseline.{off,on,final,<switch>}.jsonl` |

---

Up: [Results](../README.md)
