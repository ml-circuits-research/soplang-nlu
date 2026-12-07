# The `links` column: the semantic role of every linking word (2026-12-06)

Why: the semantic-goal layer ([docs/semantic-goal/form.md](../../semantic-goal/form.md)) writes no linking word
as a key. Every link ("to", "for", "in", "with", "and", "or", ...) becomes a standard role chosen by its meaning
(settled case 23). The syntactic circuits keep the word itself (`marker` of a `syntax.relation`, `conjunction` of a
`syntax.coordination`). The new column `links` of the syntactic CSVs (webmeet-dataset `syntactic/`) gives, for each of
those words, the role it has in that row. It is a bridge from the syntactic layer to the semantic-goal layer, and
training data for a reader that chooses roles.

Owner task 2026-12-06. Labels are written by a model, in bulk, and are not judged.

## The column

| Item | Definition |
| --- | --- |
| Name and place | `links`, right after `accepted_by` (before `checks` or `sop2`, ...). |
| Entries | `<wire id>=<value>`, joined by `; `, one entry per linking word, in the order the wires are written in the row's `sop`. Example: `r1=time:until; k1=either; r3=accompanier+negative`. |
| Which words | Every `syntax.relation` wire that has a `marker`, and every `syntax.coordination` wire that has a `conjunction`. A relation with no marker has no entry. |
| Value | `unclear`, or `<role>[:<relation>][+negative]`. |
| `role` | One name of the role list below. |
| `:<relation>` | Order or position, one of the fixed `relation` values of form.md (below). |
| `+negative` | `polarity=negative` of form.md: the word says the thing does not hold ("without", "unless"). |
| `unclear` | The role cannot be decided from the text, or the listed word is not really a linking word there. Never a guess. |
| Empty cell | The row has no linking word, or no complete answer yet (a row is written only when every linking word has a value). |
| Only `sop` | The column describes the circuit in `sop`. The further variants (`sop2`, `sop3`) have no entries. |
| Key of an answer | sha256 of the text and the `sop` circuit. A row whose circuit changes loses its value until it is asked again. |

### Values

Roles, from the table "The roles" of form.md (standard roles):

| Role | Answers |
| --- | --- |
| `agent` | who does it (passive "by") |
| `theme` | what it is done to or about; the object of a verb or noun ("I think that ...", "want to go", "the list of meetings") |
| `recipient` | who receives it or is told |
| `possessor` | whose it is; what a part or feature belongs to ("'s", "the roof of the house") |
| `location` | where |
| `time` | when |
| `source` | from where or from whom |
| `destination` | to where or into what |
| `beneficiary` | for whose benefit |
| `instrument` | with what means |
| `manner` | in what way |
| `cause` | because of what |
| `purpose` | what for |
| `condition` | under what condition |
| `topic` | about what |
| `duration` | for how long |
| `frequency` | how often |
| `accompanier` | together with whom or what |
| `whole` | the whole a part is taken from ("one of the actors") |
| `concession` | in spite of what |
| `standard` | what a comparison is made against ("than") |
| `exception` | what is left out ("except", "instead of") |

Three more names that form.md defines as keys of a wire, used here because some linking words mark exactly them:

| Name | Why it is in the list |
| --- | --- |
| `unit` | form.md key: "8 ounces of milk" is `quantity=8 unit="ounce"`; "of" marks it. Named among the roles added by settled case 23. |
| `rate` | form.md key: "per", "a" in "12 euros an hour". Named among the roles added by settled case 23. |
| `property` | form.md key: a relative clause is a wire under `property` of the thing (settled case 2); "who", "which", "that", "where" opening a relative clause, and "of"/"with" giving a feature ("a room with a view"), mark it. |

Relation values (form.md key `relation`, settled case 23): `before`, `after`, `until`, `since`, `during`, `within`,
`between`, `around`, `near`, `inside`, `outside`, `above`, `below`, `behind`, `across`, `along`, `against`, `beyond`,
`toward`, `through`.

Values for coordinations (conjunctions only). form.md says what "and" and "or" become, but has no value name for a
conjunction:

| Value | Status | Words | From form.md |
| --- | --- | --- | --- |
| `either` | form.md key | "or", "either ... or" | "or" between things is a wire listing the alternatives in `either` |
| `addition` | **provisional** (proposed here) | "and", "plus", "as well as", "nor" | "and" between things is the role repeated: no name. `addition` is the word form.md already uses for `focus=addition` ("also", "too") |
| `contrast` | **provisional** (proposed here) | "but", "yet", "whereas" | nothing yet |

A conjunction may also take a role when that is its meaning: "then" is `time:after`, "so" is `cause`. The proposal for
form.md: add `addition` and `contrast` as the values of a coordination (or say how "but" is written), so that the
column has no provisional names.

## How it is written

| Step | What |
| --- | --- |
| Question | `strategies/links-column/core.mjs`: one narrow question with a closed list. The engine sees the text, and for each linking word its wire id, the word, and the two parts it links (the head of the part it hangs from, the phrase it opens; for a conjunction the conjuncts). It answers one line per word, `T<n> <id>=<value>`. Up to 10 rows (40 linking words) per question. |
| Check | Code reads only lines whose id is a linking word of that row and whose value is in the lists; a row with a missing or bad value is asked once more alone, then left without a value. `checkColumn` checks a written cell: every key is a linking-word wire of the row, each once, every linking word has an entry, every value valid. |
| Ask | `strategies/links-column/ask.mjs` scans the CSVs, skips rows already answered (idempotent; answers cached by prompt), `--shard=i/n` gives disjoint shards to engines running at once. Answers go to `$SOP_NLU_LOCAL_DATA/links-column/answers.jsonl` (`{key, links, model}`; outside git). |
| Apply | webmeet-dataset `tools/links-column/apply.mjs`: puts the cell in, touching only that cell of each row; keeps a cell already written when it still fits the circuit, so the CSV itself is the durable copy. A file gets the column when one of its rows has a value (`--all`: every file). `--check` reports misfits. |
| real-text-qa | `syntax/train/general/real-text-qa/` is rewritten by its exporter (`tools/real-prose/export.mjs`, run hourly by soplang-nlu `$SOP_NLU_LOCAL_DATA/silver/checkpoint.sh`). The exporter now writes the `links` column itself, from the same answers and from the cells of the files it replaces; `apply.mjs` leaves that folder alone, so the two never race. |
| Engines | DeepSeek Flash through Mistral Vibe (thinking low) for the pilot and one shard; the local Qwen4-35B-A3B (`tools/local-llm.sh`, route `local:qwen4-35b-a3b`) for the bulk once the GPU is free. |

## Pilot: 300 rows, DeepSeek Flash

A seeded random sample of 300 rows with linking words from all of `syntactic/` (seed 7), 673 linking words.
299 of 300 rows complete (one row kept giving no line for one word). Cost $0.13 for 300 rows (about $0.43 per 1,000
rows), 1.6 minutes with 6 calls at once. Format: every answer line parsed; after one more ask alone, no row had a key
outside its circuit.

Role distribution (673 linking words):

| Role | Share |
| --- | --- |
| theme | 18.0% |
| location | 15.9% |
| time | 13.4% |
| addition | 9.2% |
| destination | 5.9% |
| topic | 4.6% |
| purpose | 3.7% |
| whole | 3.6% |
| property | 3.4% |
| beneficiary | 2.7% |
| source | 2.5% |
| possessor | 2.4% |
| manner | 2.2% |
| accompanier | 2.1% |
| unclear | 1.6% |
| condition, cause, duration, instrument, recipient | 1.0-1.3% each |
| contrast, standard, rate, either, unit, concession, frequency | under 1% each |

A relation value was added to 12% of the words (`location:near` 12, `time:after` 6, `destination:inside` 5,
`time:until` 5, `location:around` 5, ...). By word: "to" is theme 70, destination 30, purpose 18, recipient 7,
unclear 6; "for" beneficiary 18, theme 14, time 11, duration 7, purpose 7; "of" whole 23, theme 11, possessor 9;
"and" addition 61 of 61.

### 15 examples (random, seed 3)

| Text | `links` | My reading |
| --- | --- | --- |
| Okay, and what kind of ratings do the restaurants have? | `r1=theme` | plausible ("kind of" could also be `whole`) |
| Please send Mario a message that I will be there at 4pm. | `r1=theme; r2=time` | right |
| With further validation, this innovative technique can be used as an alternative method to traditional cytological diagnosis for higher efficiency | `r1=condition; r3=manner; r4=standard; r5=purpose` | right |
| I do not have a preference on price range. | `r1=topic` | right |
| I want to buy tickets for this weekend. | `r1=theme; r2=time` | right |
| I wish to search a film to watch | `r1=theme; r2=purpose` | right |
| Well, I'm kind of leaning toward Hunan Impression. | `r1=destination:toward` | plausible |
| I'll look those over, and I guess that's it. | `k1=addition` | right |
| do you provide any interest on the current account? | `r1=location` | doubtful (closer to `possessor` or `topic`) |
| Three rooms and the room type does not matter | `k1=addition` | right |
| I would like you to help me finding about a hotel that I'm going to stay. | `r1=theme; r2=topic; r3=unclear` | right; `unclear` is honest (the circuit hangs "to stay" oddly) |
| we need the Rent series first in the legend. and then make the font a bit bigger | `r1=location; k1=addition` | right ("and then" could be `time:after`) |
| Yes! Can you help me find a restaurant near the hotel? | `r1=location:near` | right |
| All right. Tell me about it. Is it a romantic comedy or is it just romantic? | `r1=topic; k1=either` | right |
| I want to go to Creek's End, Oregon so my friend doesn't have to drive too far. | `r1=theme; r2=destination; r3=possessor; r4=cause; r5=theme` | "so" here means "so that": `purpose`, not `cause`; "'s" inside a place name follows the circuit |

My reading of these 15: 12 right or plausible, 2 doubtful, 1 with one wrong value. In the first pilot (same sample,
earlier wording of the question) "in the evening" was `whole` and "the width of the house" `property`; the question now
names both cases (time; possessor) and the second pilot took the wording above. Not a measurement: no judge read the
pilot, and the owner rule is that training labels are not judged.

## Bulk run (state 2026-12-06 08:45)

| Engine | What | Rows written | Rate | Cost |
| --- | --- | ---: | --- | ---: |
| DeepSeek Flash | real-segments + real-text-qa, shard 0/2 (rows whose key falls in half 0 of 2) | 27,476 | 204 rows/min (6 calls at once) | $13.90 |
| DeepSeek Flash | real-segments-pieces, long-texts, real-word-variants: stopped at its $30 cap after 30,600 of 34,487 rows | 30,080 | 259 rows/min | $15.88 |
| local Qwen4-35B-A3B | real-segments + real-text-qa, shard 1/2 (running) | 3,106 when this was written | 86-95 rows/min (8 calls at once, 5 rows a call; the server also serves the qa-formaliser label job) | $0 |

DeepSeek total for this column, pilots included: **$30.03** (own ledger `$SOP_NLU_LOCAL_DATA/links-column/cache/ledger.jsonl`;
the night's other DeepSeek work is at $100.00 in `$SOP_NLU_LOCAL_DATA/silver/progress.sh`, so the night is near $130).

Rows answered per real-text folder (`node strategies/links-column/coverage.mjs`):

| Folder | Rows with linking words | Answered | DeepSeek | Qwen |
| --- | ---: | ---: | ---: | ---: |
| general/real-segments | 31,004 | 18,596 | 15,435 | 3,161 |
| general/real-text-qa | 29,156 | 11,261 | 11,261 | 0 |
| general/real-segments-pieces | 28,827 | 28,674 | 28,674 | 0 |
| general/long-texts | 5,543 | 1,419 | 1,419 | 0 |
| general/real-word-variants | 130 | 0 | 0 | 0 |

All other folders: about 876,000 rows with linking words, none asked yet. At Qwen's rate (about 90 rows a minute) they take
about a week of GPU time; DeepSeek at $0.43 per 1,000 rows would cost about $380.

Role distribution in the bulk: DeepSeek (146,680 linking words) theme 14.4%, addition 13.4%, location 10.8%,
possessor 6.6%, property 6.4%, purpose 5.5%, time 5.1%, whole 4.7%, unclear 1.7%; Qwen so far (6,581 words, mostly
the gsm8k math rows of its shard) addition 11.5%, purpose 9.4%, location 8.5%, time 8.0%, theme 7.8%, whole 7.2%,
condition 6.7%, unit 5.0%, rate 3.8%, unclear 2.1%.

### Qwen: first start wasted the GPU, fixed

The first Qwen start (07:18) asked with `effort=low`. Qwen then thinks: each call generated about 14,750 tokens up to
the token cap, took about 17 minutes and returned nothing (2 calls, both failed). Fix: `ask.mjs` asks local and Kiro
routes with `effort=none` (no thinking), as the qa-formaliser does; `tests/benchmark/llm-call.mjs` takes
`LOCAL_LLM_MAX_TOKENS` (the chain sets 600; an answer is 20-100 tokens) so a runaway answer stops early and counts as
failed; 5 rows a call instead of 10. Test of 5 calls by hand: 5 of 5 valid, 10-22 s each, 22 of 25 rows complete (23
after asking the rest alone). After the restart: 254 of 254 calls valid, 25 s a call on average, 67 answer tokens on
average, 98.8% of rows complete at the first ask.

### What runs now

`$SOP_NLU_LOCAL_DATA/links-column/qwen-chain2.sh` (PID in `qwen-chain.pid`): waits for the running wave-1 ask (exact PID),
then asks with Qwen: the rest of the second real-text wave (what DeepSeek left), real text again with all shards (rows
exported since, rows left incomplete), applies the answers (`tools/links-column/apply.mjs`, files written, not
committed), then all other folders, and applies again. real-text-qa takes the answers at each hourly export.
