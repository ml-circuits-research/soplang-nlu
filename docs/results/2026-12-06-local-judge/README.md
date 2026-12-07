# Local syntax judge: part by part with local Qwen (2026-12-06)

**Question.** Can the local Qwen4-35B-A3B server (`tools/local-llm.sh`, shared with the labelling clients) judge
syntax circuits in place of the paid DeepSeek judge (`deepseek-v4-1-flash-1017` through Vibe), if a circuit is judged
part by part ("wire by wire") instead of as a whole?

**Answer in short.** Not yet as a replacement; usable now as a pre-filter in a hybrid.

- On 375 held-out circuits, with batches in mixed order (the honest setting, see "Batch order"), the local judge
  agrees with DeepSeek on **73%** of a sample balanced 50/50 between accepted and rejected circuits. Weighted to the
  real mix of circuits it is **80%**; on NLU messages, **87%**.
- **Over-rejection** (local says no, DeepSeek accepted): 17 of 175. By my reading, 11 are unjustified, 3 borderline
  and 3 justified. So about 6% of good circuits would be wrongly rejected.
- **Missed rejections** (local says yes, DeepSeek rejected): 84 of 200. 13 are severe (a lost verb or command, a noun
  made the verb), 47 moderate (a wrong tie, head or split name; the meaning can still be recovered) and 24 minor (a
  defensible reading, odd text, or DeepSeek's own votes split).
- **Hybrid:** local decides when it is confident (pWrong < 0.15 accepts, pWrong ≥ 0.9 rejects). The rest goes to
  DeepSeek: **46% of circuits** (44% weighted to the real mix). Local agrees with DeepSeek on 88% of the circuits it
  decides. **None of the 13 severe misses is decided locally**: all go to DeepSeek. The weak point that remains is
  6 confident, unjustified over-rejections.
- **Throughput**, while the two labelling clients ran (8 server slots busy): about **20 circuits/min** with 4
  parallel requests and about **45 circuits/min** with 7. Each call holds 8 circuits: about 4,800 prompt tokens and
  500 answer tokens, about 80 s in the queue.

Owner correction (2026-12-06): there is no agreement threshold to pass. The local judge is the intended direction,
and the bar is to convince the local model. What matters is the kind and severity of each disagreement, so the
sections below list them case by case. Agreement is given for information only.

## Design

`tests/benchmark/syntax/local-judge/`:

| File | What it does |
| --- | --- |
| `render.mjs` | Writes a circuit as numbered parts in plain words. Each clause, nominal, relation and coordination is one line with the words it holds; `#n` points to part n. Part 0 lists the verbs of the whole circuit (a coverage check: a verb with no clause, or a noun made a verb). |
| `rules-digest.md` | A short version of `../rules.md` (about 2,800 tokens): the schema, grades L1-L6, the readings that pass, how to check each kind of part, and 6 worked examples (invented sentences). |
| `judge.mjs` | One call holds the digest and 8 circuits. The model answers one line per part: `<k>.<n> ok` or `<k>.<n> wrong <grade> '<words>' <why>`. Thinking is off, temperature 0, and token log-probabilities are on. |

Aggregation: P(wrong) of a part is read from the log-probabilities of the "ok"/"wrong" token. A circuit's pWrong is
the largest of its parts. If a "wrong" note quotes no words of the message, its pWrong is halved (rules.md: if you
cannot quote the words, the circuit is acceptable). Circuits with pWrong ≥ 0.8 are rejected, with the grade of the
worst part. A circuit that fails `validateSyntax` is rejected in code. A batch with no usable answer is asked again
one circuit at a time. Each verdict carries `route`: `local` or `deepseek`, the hybrid band.

Deterministic checks tried: a nominal tied to nothing. DeepSeek rejects only 52% of such circuits (19,795 reference
circuits outside the sample), so this check is not used as a rule.

## Calibration

- **Reference:** the DeepSeek one-judge verdicts (`../2026-12-05-one-judge/verdicts.jsonl`) and the new verdicts of
  `../2026-12-06-ensemble-c22/` and `../2026-12-06-small-fixes-stack/`. Where a circuit had 3 votes, the majority
  is the reference. No DeepSeek call was made.
- **Sample** (`sample.mjs`, `sample.jsonl`): 600 circuits in 16 equal cells: NLU or real piece × length band (1-5,
  6-10, 11-20, 21+ words) × accepted or rejected. A hash of the text splits it: **dev 225** (prompts and thresholds
  were developed on these) and **held-out 375** (reported). One text never stands in both. `population.json` holds
  the cell sizes of all 20,000 reference circuits, used for the weighted figures.
- **Development** on dev only. A first digest without examples caught about half of DeepSeek's rejections on a
  57-circuit dev slice (version b). Worked examples (version c) made it catch more, but then it over-rejected code
  and predicate adjectives, so cases for those were added (version d). Part 0, the verb coverage check, was added last
  (version e).

### Held-out results (375 circuits)

| Version, batches, threshold | Agreement (balanced) | DeepSeek accepted: local accepts too | DeepSeek rejected: local rejects too | Weighted to the real mix | NLU, weighted |
| --- | ---: | ---: | ---: | ---: | ---: |
| **e, mixed order (honest), 0.8** | **73.1%** | **90.3%** (158/175) | **58.0%** (116/200) | **80.0%** | **87.3%** |
| e, mixed order, 0.7 | 76.3% | 86.9% | 67.0% | 80.9% | - |
| e, batches ordered by sample cell, 0.7 | 80.5% | 94.3% | 68.5% | 85.9% | 90.4% |
| d (no part 0), ordered by cell, 0.7 | 75.7% | 93.7% | 60.0% | 84.8% | 87.5% |

By length (e, mixed order, 0.8): 1-5 words 77%, 6-10 words 73%, 11-20 words 76%, 21+ words 66%. By source: NLU
71%, real pieces 75% (balanced sample). Grades agree on most shared rejections. L1 against L5 differ often (11):
both name a lost or false verb.

### Batch order matters

Both orders above are honest about the texts: the held-out texts were never used for development. They differ in how
batches were formed. `sample.jsonl` is sorted by cell, so in vote 1 a batch of 8 holds mostly circuits that DeepSeek
judged the same way. Vote 2 shuffles the same circuits. The ordered run agrees more (80.5% against 76.3% at 0.7). So
the model is pulled by its neighbours in a batch, and the ordered figure overstates what a real benchmark run (mixed
batches) would get. The thresholds for the mixed-order line were chosen on the shuffled dev run. Between the two
votes, 15.5% of verdicts flip. DeepSeek's own re-judge flip rate is 8.5%.

## What the disagreements are (held-out, version e, mixed order, threshold 0.8)

The reading of every disagreement is in `review-held-shuffled.json`. Readings for the ordered-batch runs are in
`review-held.json` (version e) and `review-held-d.json` (version d). The full cases, with every part, both notes and
the core difference to another judged circuit of the same text, are in `runs/held-e-v2-disagree.md`.

### Local says NO, DeepSeek accepted (17): justified 3, borderline 3, unjustified 11

| Message (id) | Local rejection: part, grade, note (pWrong) | Reading |
| --- | --- | --- |
| Give me the times and numbers of all trains that go to Chennai with a pie chart. (s094) | #9 L1 'go' the clause is relative (subject "that" = trains); it is declarative, not nonfinite (0.97) | **justified**: the relative clause 'that go to Chennai' is finite but written nonfinite (L1) |
| set my status as going to The Handmade & Reclaimed Market (s114) | #8 L3 'The Handmade & Reclaimed Market' one nominal split into three parts (1.00) | **justified**: the name 'The Handmade & Reclaimed Market' is split into a coordination of two nominals |
| Permafrost thawing (s307) | #2 L1 'thawing' a verb written as declarative; the message is a fragment (0.88) | **justified**: 'Permafrost thawing': a bare -ing verb written as a declarative clause; nonfinite or fragment is right (minor) |
| For those records from the products and each product's manufacturer, find name … (s188) | #0 L1 'ascending' is no verb here (1.00) | **borderline**: 'ascending' as the verb of a nonfinite clause in 'show in ascending' is a stretch but readable |
| Your objective is to use eloquent and sophisticated expressions, while preservi… (s381) | #6 L3 'and' the coordination joins "eloquent" with "sophisticated expressions" instead of joining the two… (0.90) | **borderline**: 'eloquent' as its own nominal coordinated with 'sophisticated expressions' is a stretch; two adjectives of one noun |
| The topic of quantum entanglement is at the heart of the disparity between clas… (s466) | #9 L3 'between' the relation starts from the verb; "between" modifies "disparity" (0.95) | **borderline**: 'between' started at 'is' instead of 'the disparity' (clause start is allowed, but grammar hardly allows it); 'present' as a nomi… |
| For those employees who do not work in departments with managers that have ids … (s182) | #12 L3 'between' the relation has the wrong end; "between" modifies "ids", not "have" (0.95) | **unjustified**: 'with managers' and 'between 100 and 200' starting at their clauses is allowed |
| For those records from the products and each product's manufacturer, find name … (s189) | #16 L3 'attribute founder' head should be "founder" not "attribute"; "attribute founder" is one nominal wi… (0.98) | **unjustified**: 'attribute founder' with the noun 'attribute' as head and the name as dependent passes |
| Things to do in Atlanta next weekend (s245) | #3 L3 'next weekend' a time phrase held as a complement; it is a clause modifier (0.83) | **unjustified**: 'next weekend' as complement of 'do': what a complement is to the verb is not judged |
| C. 100 m/s (s330) | #4 L3 'C' '100 m s' the relation has the wrong end; it should go from the fragment to "C" (0.86) | **unjustified**: the item label 'C' tied to its fragment by a relation without marker is the rule for lists |
| If the ticket is $2 per person, how much is the total money earned by the bus? (s399) | #7 L1 'is' an auxiliary held as the main verb; the main verb is "earned" (0.84) | **unjustified**: 'how much is the total money earned' read as a passive question ('is ... earned') is plausible; the model's note contradicts the … |
| Please rewrite the following sentence in a serious tone, similar to the preside… (s469) | #5 L3 'to' the relation has the wrong end; "similar to" is one relation, not "to" from the verb (0.88) | **unjustified**: 'similar to the president': the 'to' relation starting at the clause is the allowed fallback, 'similar' being a modifier |
| Write a current and up to date information of a constructive guide for my Venic… (s470) | #2 L3 'and' 'up' 'to' a linking word held as a nominal word (0.96) | **unjustified**: 'current and up to date' as dependents of 'information' is a plausible compound adjective |
| If we take this step, we can confidently anticipate a reversal in this recent t… (s487) | #0 L5 'return' the verb is missing from the list (0.98) | **unjustified**: 'return to profitability' after 'a reversal ... and' is a noun reading; no verb is lost |
| Paragraph 1 must start with the word booster. (s532) | #2 L3 '1' the nominal is split; "Paragraph 1" is one nominal (0.98) | **unjustified**: 'Paragraph 1' as two nominals tied together is allowed (the case 'block 2') |
| C. Earth's continents became separated. (s535) | #6 L1 'separated' is no verb here; it is an adjective after "became" (0.97) | **unjustified**: 'became separated' with 'separated' as a nonfinite clause tied to 'became' is a plausible reading |
| Separated them by 6 asterisk symbols, like below: (s561) | #6 L3 'below' a place word held as a nominal; it is a clause modifier (0.87) | **unjustified**: 'like below' with 'below' as a nominal after the marker is plausible |
Patterns of the unjustified rejections:

- The model forgets "several readings pass": a relation that starts at the clause (s182, s469), a label tied by
  a relation without a marker (s330), a number after a noun as its own nominal (s532).
- It contradicts a rule that is written out: an imperative after "or" (s479, in the ordered run).
- It sometimes asks for what the circuit already has ("head should be attribute", s157 and s161 in version d).

Six of the 11 have pWrong ≥ 0.9, so the hybrid keeps them local.

### Local says YES, DeepSeek rejected (84): severe 13, moderate 47, minor 24

All 13 severe cases, and examples of the other two classes (all 84 are in the review file):

| Message (id) | DeepSeek rejection | Local pWrong | Severity |
| --- | --- | --- | --- |
| With Grubhub order Tacobell. (s048) | L1 'order' is a noun head; the command 'order Tacobell' is lost | 0.39 | severe |
| make the woman clap (s068) | L5 'clap' is a verb held as a modifier; clause lost | 0.76 | severe |
| open google keep (s070) | L1 'keep' is written as a verb, but 'google keep' is one name | 0.32 | severe |
| Why do you charge for payments? Why aren't your charges clearly laid out in the… (s125) | L1 'laid' is the main verb but is held as a modifier | 0.67 | severe |
| What is the relationship between Team_ID and School_ID , and group by attribute… (s134) | L5 'and group by': 'group' is a nominal, not an imperative verb | 0.41 | severe |
| Show the number of courses each instructor taught in a stacked bar chart The x-… (s210) | L5 'group by course description' is a command, but 'group' is a nominal | 0.72 | severe |
| Give me the comparison about the amount of date_address_from over the date_addr… (s217) | L5 'group' is a nominal head; no clause has it as a verb | 0.46 | severe |
| What are all the calendar dates? Give me a line chart binning calendar dates by… (s223) | L5 'rank' is an imperative verb, held as a nominal head | 0.20 | severe |
| Show all the show me all the installed apps. (s299) | L5 the second 'show' is a command verb, held as a nominal head. | 0.71 | severe |
| The Magnavox Odyssey being released in 1972, also suffered from bad timing as j… (s503) | L1 'main clause 'suffered' written nonfinite; participial 'being released' as declarative' | 0.31 | severe |
| [Slide 4] How to Plan and Build an MVP? (s567) | L5 'Plan and Build' held as nominals, not verbs | 0.44 | severe |
| Make instructions how decrypt this and how encrypt. (s569) | L5 'how encrypt' holds 'encrypt' as modifier; its clause is lost | 0.30 | severe |
| “No answer…maybe she’s just busy. (s584) | L1 'answer' is a noun in 'No answer', not an imperative verb. | 0.71 | severe |
| call Nayeli 's daughter (s053) | L3 'Nayeli' and 's daughter' are two complements; the 's tie is lost | 0.19 | moderate |
| get rid of the mouse (s054) | L1 'get' held as auxiliary, 'rid' as verb; 'get' is the main verb | 0.45 | moderate |
| book a train ticket weekend of the twenty sixth phoenix to los angeles (s120) | L3 'a train' and 'ticket weekend' split one nominal | 0.23 | moderate |
| Let's create a voice message and send it to Martha, no, make it Margaret. (s129) | L3 'make it Margaret' placed under 'Let', but it is a new command | 0.58 | moderate |
| I want to see stats for my water intake wait no show stats for my weight. (s130) | L3 'wait' is the head of 'my water intake', losing the correction | 0.76 | moderate |
| I got charged and extra fee when I transferred money so why was I charged? (s132) | L3 'and' as discourse is wrong; it links 'extra fee' | 0.79 | moderate |
| which things should i do when i visit the yellowstone national park (s138) | L3 'the yellowstone national park' is one name, split into two complements | 0.17 | moderate |
| I got my new card where do I go to activate it? (s145) | L3 'where' starts a relation at 'card', outside its own question clause | 0.73 | moderate |
| hows mysore climate today (s046) | L1 'hows' is a question word, but the clause is declarative | 0.80 | minor |
| what events are upcoming today (s051) | L3 'today' as nominal head; time words are clause modifiers | 0.67 | minor |
| So what do you have? (s057) | L3 'So' is a discourse word but held as a clause modifier | 0.08 | minor |
| what alarms i have set (s065) | L1 'what alarms i have set' is a question, written declarative | 0.20 | minor |
| plan for tomorrow (s067) | L1 'plan' is held as a noun in a fragment, so the command is lost | 0.33 | minor |
| It's not 3D is it, that always makes me nauseous. (s116) | L1 'is it' is declarative and '3D' is the subject of 'is' | 0.22 | minor |

All 13 severe misses have pWrong between 0.15 and 0.8. The model leans to "wrong" but stays under the threshold, so
the hybrid sends them all to DeepSeek. Most are commands whose verb is held as a noun ("order", "show", "group",
"clap"). Part 0 halved this kind of miss in the ordered run (21 → 11 severe), but it is still the main gap.

## Hybrid

| Hybrid (held-out, mixed order) | Decided locally | Local agrees with DeepSeek there | Sent to DeepSeek |
| --- | ---: | ---: | ---: |
| pWrong < 0.15 accept, ≥ 0.9 reject (one vote) | 54.1% | 88.2% | 45.9% (43.7% weighted to the real mix) |
| pWrong < 0.15 accept only | 25.6% | 86.5% | 74.4% |
| two votes, unanimous decides (one ordered, one shuffled vote) | 84.5% | 83.6% | 15.5% |

Severity inside the first hybrid: of the circuits it decides locally, the misses are 7 minor and 6 moderate, and none
is severe. The wrong rejections are 6 unjustified and 3 borderline. The two-vote hybrid sends the least to DeepSeek,
but agrees less where it decides.

## Recommendation

**Not yet a replacement; the hybrid can start now.** Run the local judge first and send DeepSeek only the
circuits in the uncertain band (about 45%). That halves the DeepSeek cost, and every severe miss still goes to
DeepSeek. Before the local judge can replace DeepSeek:

1. Fix the batch bias. Judge in mixed batches, or in smaller ones (2-4 circuits) at a higher prompt cost, and
   re-measure.
2. Add "passes" cases to the digest for the unjustified patterns above (start of a relation at the clause, labels,
   number after a noun). Develop them on dev only.
3. Ask a separate yes/no question per command-like first word ("is 'order' the verb here?"). Most severe misses are
   lost commands, where the model stays between 0.15 and 0.8.
4. Re-run the held-out sample once, mixed order, and review the disagreements again.

The official benchmark is not switched. That decision belongs to the owner.

## How to rebuild

```sh
cd $SOP_NLU_RUNS/2026-12-06-local-judge
node sample.mjs                                   # sample.jsonl, population.json (dev.jsonl / held.jsonl: id, text, sop of each split)
J=../../tests/benchmark/syntax/local-judge/judge.mjs
node $J held.jsonl --vote 1 --out runs/held-e-v1.jsonl --width 3    # batches in sample order
node $J held.jsonl --vote 2 --out runs/held-e-v2.jsonl --width 3    # shuffled batches
node score.mjs runs/held-e-v2.jsonl --threshold 0.8 --band 0.15,0.9
node score.mjs runs/held-e-v1.jsonl runs/held-e-v2.jsonl --threshold 0.8   # two-vote hybrid
node disagreements.mjs runs/held-e-v2.jsonl --threshold 0.8 > runs/held-e-v2-disagree.md
```

Model answers are cached by prompt in `$SOP_NLU_LOCAL_DATA/local-judge/cache/`, so a re-run with the same prompts makes no
calls.

## Files

| File | What it holds |
| --- | --- |
| `sample.jsonl`, `population.json`, `dev.jsonl`, `held.jsonl` | the calibration sample with the DeepSeek reference |
| `runs/dev-c`, `dev-d`, `dev-e` (+ `-v2` shuffled) | dev runs of the digest versions c (examples), d (added passes), e (part 0) |
| `runs/held-d-v1`, `held-e-v1`, `held-e-v2` | held-out runs; `*-disagree.md` are the disagreement listings, `*-score.json` the scores |
| `review-held-shuffled.json`, `review-held.json`, `review-held-d.json` | my reading of every held-out disagreement |
| `sample.mjs`, `score.mjs`, `disagreements.mjs` | the pipeline |

## Round 2 (2026-12-07: now the default)

Owner decision: local Qwen judges every new circuit; its acceptances stand; only its rejections go to DeepSeek once
(accepted ones become L10 variants). So there is no middle band; what matters is the share Qwen rejects, unjustified
over-rejections (each costs a DeepSeek call) and severe misses (lost command, noun made verb).

Changes. Since 2026-12-07 these are the defaults of `judge.mjs` (`--rules digest-f --verb on --appeal nonverb
--appeal-threshold 0.1 --rows 8 --vote 2`). Round 1 is reproduced with `--rules digest --verb off --appeal off`
(its prompts are unchanged, so its cached answers stay valid):

| Flag | What it does |
| --- | --- |
| `--rules digest-f` | `rules-digest-f.md`: more readings that pass (relation start at the clause or a noun, item labels, "Chapter 3" as two tied nominals, time phrases with a noun, "then" as conjunction, "-ing"/"-ed" nonfinite clauses) and two all-"ok" worked examples (invented sentences). |
| `--verb on` | `verb-check.mjs`: candidates chosen in code (nominal or modifier words first in a sentence/item, after punctuation, after "and/or/to/then/how...", after a causative's complement, before "me/us/him/them"); one short yes/no call each; P(yes) >= 0.9 (`--verb-threshold`) rejects (L1/L5). |
| `--appeal on` | `appeal.mjs`: each rejected part (up to 3) is asked again with only the "what passes" rules; the rejection stands when P(break) >= 0.5 (`--appeal-threshold`). Not yet tuned. |

Partial dev results (`runs/r2/`, digest f + verb check; the server was stopped for GPU training mid-run):

- Order flips between runs with different batch neighbours, pooled over all pairs that involve 8-circuit batches:
  30/334 = 9.0% (round 1, ordered vs shuffled: 15.5%; DeepSeek re-judge: 8.5%). 8 vs 8 alone: 2/27. Batches of 1
  have no neighbour by construction but cost about 7 times the prompt tokens (about 4,300 tokens per circuit; the host
  prompt cache is off). Proposed setting: 8-circuit batches in shuffled order.
- Verb check on dev (about 1.1 candidates per circuit): 8 circuits with P(yes) >= 0.9, 7 of them DeepSeek rejections
  ("substitute tomatoes...", "post to sabrina", "has robert emails me", "Log using...", "(Round your answer"), 1
  borderline over-rejection ("Stack bar chart of ..."). Below 0.9 nothing is rejected.
- Batches of 1 on 142 dev circuits: DeepSeek-accepted kept 62/69; the 7 rejections are mostly unjustified (relative
  "that" from the clause, "If" relation start, markup "*", adjectives as verbs), the target of `--appeal`.

Dev tuning chose `--appeal nonverb` (appeal only non-verb rejections, never L1/L5) with `--appeal-threshold 0.1`.

### Held-out result (375 circuits, shuffled batches, threshold 0.8)

| | Round 1 (version e, shuffled) | Round 2 (default now) |
| --- | ---: | ---: |
| DeepSeek accepted, local rejects (each costs a DeepSeek call) | 17 | 9 |
| DeepSeek rejected, local accepts (missed) | 84 | 96 |
| Severe misses (lost verb or command, noun made verb) | 13 | about 10 |
| Share of circuits rejected locally (goes to DeepSeek) | 35.5% | 30.1% |

- Of round 1's 13 severe misses, round 2 rejects 6 at 0.8 (10 at 0.5), for example "make the woman clap" and the lost
  commands. Of round 1's 11 unjustified over-rejections, round 2 keeps 4.
- 25 misses are new in round 2 (accepted now, not in round 1's list). By my reading 3 are severe: "Stanley biked at
  10 miles per hour" ('biked' held as a noun head, pWrong 0.00), "Add attend music festival..." ('attend' held as a
  dependent, 0.75) and a long chemistry problem ('mixed' held as a modifier, 0.79). The rest are moderate ties or
  splits ("egg white", "next steps", "alexa" as subject, "in list format" start) or minor.
- The extra misses are mostly moderate or minor; the severe ones and the wrong rejections both fall. Nothing grave or
  implausible, so round 2 is the default, per the owner's rule (Qwen is the judge; its errors are tolerated unless
  catastrophic).
- The dev gain (wrong rejections 8 → 4) held on held-out (17 → 9); the dev loss in catches (51 → 45 of 100) also
  held (missed 84 → 96 of 200).

Rebuild (cached, no model calls): `node $J held.jsonl --out runs/r2/held-g-v2-nv01.jsonl`, then
`node score.mjs runs/r2/held-g-v2-nv01.jsonl --split held --threshold 0.8` and
`node disagreements.mjs runs/r2/held-g-v2-nv01.jsonl --split held --threshold 0.8 > runs/r2/held-g-v2-nv01-disagree.md`.
