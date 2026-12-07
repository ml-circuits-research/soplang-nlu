[Home](../../docs/README.md) › [Semantic-goal layer](../../docs/semantic-goal/README.md) › Oracle hints

# Would a better syntacticSegmenter fix the semantic-goal layer? A ceiling measurement (2026-12-07)

**Question (owner).** The segmenter's three hint heads did not help the rules on benchmark 1
([segmenter hints](../2026-12-07-segmenter-hints/README.md): rules alone 86.5% wires plausible, rules + hints 84.8%).
Is the segmenter the bottleneck (better heads, more data would pay), or are the rules? Measured with **oracle hints**:
perfect hints computed from benchmark 1's own labels, given to the rules in place of the model's. No training. The same
question for the syntax side: how many brainVSS failures on long pieces come from the segmenter's channel? Kind:
Reference (measurement record).

**Answer in short.**

- **The rules are the bottleneck, not the segmenter.** With perfect hints, wires plausible move from 86.5% to at most
  87.8% (+1.3 points, about the judge's noise), and pronouns right do not move at all (58.1% → 57.0%). A perfect act
  head raises agreement with the label types from 82.7% to 90.9%, but the judge finds almost the same number of wrong
  wires (185 → 182). Better heads would pay at most about one point under today's rules.
- **Why:** most wrong wires are out of a word hint's reach. 31 of the 44 goal wires the judge rejects for their type are
  goals that should not exist (pasted script lines, rhetorical questions, capability statements read as goals); 67 of
  the 111 wrong types are inner wires, which the act hint never reaches; pronouns fail because the right antecedent is
  not among the rules' candidates (13), or is in another sentence, which a piece-level hint can only call "outside" (19).
- **Syntax side:** of 144 brainVSS (c24) failures on long real pieces, a perfect word-role channel fixes 37 (25.7%; at
  most 50, 34.7%, if all 13 circuits the local judge rejected were accepted on a second opinion). **89 (61.8%) read
  exactly the same wrong circuit with a perfect channel**: the reader's own errors. Coordination scope, the largest
  cause, is fixed in only 6 of 31.
- **What to improve:** the goal rules (which clauses become goals, pasted material, inner-wire types, reference
  candidates, a turn-level reference resolver), not the hint heads; on the syntax side the reader (coordination scope,
  subordinate clauses), with the segmenter's role head worth at most a quarter of the long-piece failures.

## Terms used here

| Term | Meaning |
| --- | --- |
| Oracle hint | A hint computed from the benchmark's labels instead of predicted: what a perfect hint head would give. Evaluation only: never written to training data. |
| act, ref, person | The three hint heads of syntacticSegmenter (`strategies/syntactic-segmenter/hints.py`): the wire type of the goal wire a word stands for (20 types), where a pronoun points (a word of the same piece, `none` = no referent, `outside` = not in this piece), and person or group. |
| with, alone | How the rules use the hints (`SOP_GOAL_HINTS`, `strategies/goal-rules/hints.mjs`). `with`: as hints (a goal typed info, query or task takes a sure hint of another type; a pronoun's candidate at the hinted word is preferred; for `outside` the same-sentence candidates weigh less). `alone`: the hints decide what they cover (every goal type at its head word, every pronoun). |
| act only, ref only, all | `SOP_GOAL_HINT_PARTS=act`, `=ref`, or both. |
| off | The rules alone, no hints (today's default). |
| Wires plausible | Share of the goals' own wires the local judge (Qwen4-35B-A3B through pworker) finds plausible, wire by wire. |
| Pronouns right | The reference decisions on pronouns (93 of the 127 reference decisions) whose choice the judge accepts. |
| Type agreement | Goal types of the rules against the label types of paired goals (`type-accuracy.mjs`; query and task count as one). Circular here: the oracle act comes from the same labels. |
| Channel | The 15 numbers per word that brainVSS reads from the segmenter: a distribution over 14 word roles (the wire type and key holding the word) and the probability that the word starts a value. |
| c24 | brainVSS training run 24, the installed model. |

## How the oracle hints were made (`oracle-hints.mjs`)

| Head | Source |
| --- | --- |
| act, person | The code that builds the heads' training labels, `hints-data.mjs rowLabels`, run on the 100 rows of `webmeet-dataset/semantic-goal/benchmark-1/` (column `typed` first). A word gets the type of the label goal wire whose concept or name it is. |
| ref | The judged reference decisions of benchmark 1 (`webmeet-dataset/annotations/semantic-goal/judged/`, pronouns). An accepted choice gives the target: its word when it is in the same piece (15), else `outside` (46). With no accepted choice, the judge's blind answer: `same` → the first content word of the judge's reason found in the piece (16), `sentence`/`message`/`outside` → `outside` (16). Pronouns with no judged record: `rowLabels`' counting label (6). |
| Probability | 1 for every oracle hint; a word with no label gets no hint, so the rules decide alone there. |

Coverage: 217 pieces with a label, 724 words with an act label, 806 with person, 99 pronoun targets. 91 of the 93
pronoun decisions of the rules got an oracle target (31 a word of the same piece, 60 `outside`; none `none`). 173 of
the 401 goals the rules type have an act label at their head word (the other 228 are goals with no label counterpart
or whose head word is not the label's concept word).

The readings are those of the [segmenter-hints run](../2026-12-07-segmenter-hints/README.md) (combVSS syntax), with
the model's hints replaced (`syntax.combvss.*.jsonl` here). One code change: `alignHints` accepts a word with no hint.

## Semantic goals: rules alone against oracle hints (benchmark 1)

Verdicts: 115 new goal verdicts and 18 new reference verdicts in
`webmeet-dataset/annotations/semantic-goal/judged/2026-12-07-oracle-hints.jsonl`; the rest reused from the store.

| Mode | Wires plausible | Wrong wires | Wrong for type | Pronouns right | References right (all kinds) | Type agreement |
| --- | --- | --- | --- | --- | --- | --- |
| off: rules alone | 86.5% (1,181 of 1,366) | 185 | 111 | 58.1% (54 of 93) | 79 of 127 | 82.7% (191 of 231) |
| with, oracle act only | 86.6% (1,181 of 1,363) | 182 | 110 | 58.1% | 79 of 127 | 90.9% (210) |
| with, oracle ref only | 86.0% (1,186 of 1,379) | 193 | 112 | 57.0% (53 of 93) | 78 of 127 | |
| with, oracle all | **87.8%** (1,211 of 1,379) | 168 | 93 | 57.0% | 78 of 127 | 90.9% |
| alone, oracle act only | 86.4% (1,177 of 1,363) | 186 | 113 | 58.1% | 79 of 127 | 93.5% (216) |
| alone, oracle ref only | 82.4% (1,131 of 1,372) | 241 | 154 | 35.1% (33 of 94) | 58 of 128 | |
| alone, oracle all | 85.4% (1,172 of 1,372) | 200 | 112 | 35.1% | 58 of 128 | 93.5% |
| for comparison: model hints, with | 84.8% | 207 | | 54.8% | 76 of 127 | 83.5% |

The parts do not add up ("all" is better than either part alone): a changed circuit is judged again as a whole, and its
unchanged wires can get another verdict. Differences of about one point are within that noise.

**Reading.** Perfect hints give at most +1.3 points of wires plausible and no pronoun. The act head, made perfect, moves
the type agreement with the labels by 8 to 11 points, yet the judge sees the same number of wrong wires: the types the
labels and the rules disagree on are mostly not the ones the judge rejects. A perfect reference head is worth nothing
under `with` and harmful under `alone`.

## Where the correct hints are lost: the rule paths, with counts

From `analyse.mjs` (goal by goal and pronoun by pronoun, off against oracle; `analysis.with.json`, `analysis.alone.json`).

**Act.** The rules alone have 111 wires wrong for their type; 44 of them are goal wires.

| Path | Count | What it means |
| --- | --- | --- |
| Inner wires: the act hint is applied only at the goal wire (`links.mjs actHint` on the root) | 67 of 111 wrong types | Things inside a goal (an info that should be a query, a constraint inside a task) never see the hint. |
| Goal wires with no label counterpart | 31 of 44 | The rules made a goal where the labels have none: pasted script or slide lines read as requests, rhetorical questions read as queries, capability statements ("DAN can …") read as facts. A type hint cannot fix a goal that should not exist; the fix is which clauses become goals. |
| Oracle gives another type, `with` uses it | 7 of 44 | 5 become right, 2 stay wrong. |
| Oracle gives another type, `with` ignores it | 2 of 44 | `with` only replaces info/query/task by a non-default type (query → task and constraint → task are left); `alone` uses both. |
| Label says another type, but no oracle hint at the rules' head word | 2 of 44 | The rules' goal wire stands on another word than the label's concept. |
| Label has the rules' type, the judge rejects it | 2 of 44 | The judge and the label disagree. |
| Correct (label) type applied, the wire built for it judged wrong | 5 goals under `with` (3 were right before) | task → constraint (1) and info → constraint (2) judged wrong type; info → expressive (1); task → preference built with a grammar error (1). The circuit the rules build for the new type is not rebuilt to suit it. |

**References** (93 pronouns, `with`, oracle ref).

| Oracle target | Right before and after | Fixed | Broken | Wrong, same choice | Wrong, other choice |
| --- | --- | --- | --- | --- | --- |
| A word of the same piece (31) | 13 | 1 | 0 | 11 | 6 |
| `outside` the piece (60) | 39 | 0 | 2 | 12 | 7 |
| no oracle target (2) | 0 | 0 | 0 | 1 | 1 |

| Path | Count | What it means |
| --- | --- | --- |
| Hinted word not among the rules' candidates | 13 (`with`), 15 (`alone`) | The antecedent is filtered out or never proposed: "her" → "the girl" while "he/she" take only known persons (fix 6 keeps "Parents"); "it" → an event or a clause ("imagining … combat", "Celestine's condition"); "it" in an idiom ("hit it off"). |
| `outside` carries no sentence | 19 stay wrong, 2 broken (`with`); 20 broken (`alone`) | The hint can only say "not in this piece". `with` merely weighs same-sentence candidates less and the rules still pick the wrong earlier thing ("they" → Celestine and Luciana, "these" → the car companies); `alone` takes the latest earlier candidate that agrees in number, which breaks 20 right choices. |
| `none` | 0 | The judged decisions gave no "no referent" case at a pronoun the rules decided. |

Caveat: 16 of the 31 same-piece targets are placed from the judge's reason by a word match, so a few oracle targets
may point at the wrong word of the right phrase; this does not change the counts above much (11 wrong "same choice"
cases are the hinted word not being a candidate at all).

## Syntax: brainVSS long-piece failures with a gold channel (`syntax-gold/`)

From [brainVSS long-piece errors](../2026-12-07-brainvss-long-errors/README.md): the c24 failures on real pieces of 21+
words (175 failures, 157 texts). 144 texts have an accepted circuit in the syntax verdict store
(`webmeet-dataset/annotations/syntax/v1/judged`); from it, the gold channel: per word a one-hot role
(`labels.mjs roleTags`, the labels the segmenter's role and start heads learn) and the start flag. brainVSS read each
text twice through the library, exactly as official v4 reads (`read-v4.mjs brainvss`: beam, first-reading selector,
long pieces cut in parts), once with its own channel and once with the gold one (`SOP_NLU_BRAINVSS_CHANNELS`, a new
evaluation-only switch of `worker.py`; a part of a long piece gets the rows of its words; 191 parts replaced, 18 parts
not, where a quoted passage stands as "X"). Only the channel is replaced: the cut of long pieces and the selector's
segmenter scores stay the model's. CPU only, one thread per process, about 10 minutes.

| Reading | Accepted | Rejected |
| --- | --- | --- |
| Own channel (reproduces the failures) | 0 | 144 |
| Gold channel | **37 (25.7%)**: 15 known accepted circuits, 22 accepted by the local judge (new, in `2026-12-07-oracle-hints-syntax.jsonl` of the store) | 107: 89 the same circuit as with its own channel, 5 known rejected, 13 rejected by the local judge (a second opinion was not asked) |

By cause (the hand-assigned main cause of the long-errors page): accepted with the gold channel / failures; in brackets
how many readings changed at all.

| Cause | Fixed by a perfect channel |
| --- | --- |
| Coordination scope (COORD) | 6 of 31 (8 changed) |
| Clause form (FORM) | 4 of 16 (6) |
| Subject or complement (ROLE) | 2 of 14 (5) |
| Quoted text (QUOTE) | 3 of 13 (6) |
| A verb lost inside a nominal (VERBLOST) | 5 of 12 (6) |
| Noun phrase head or span (NOMINAL) | 5 of 12 (7) |
| A non-verb made a verb (NONVERB) | 3 of 12 (6) |
| Layout inside a sentence (LAYOUT) | 3 of 11 (3) |
| Attachment of a long modifier (ATTACH) | 3 of 10 (3) |
| Relative and subordinate clauses (SUBCL) | 1 of 8 (2) |
| Abbreviations (ABBREV), cut across a sentence end (CUT) | 2 of 5 (3) |

**Reading.** At most a quarter to a third of brainVSS's long-piece failures trace to the role channel; six in ten are
read wrong the same way with perfect roles. The channel matters most for the word-level causes (verb lost, nominal span,
non-verb as verb: 13 of 36) and least for structure (coordination scope, subordinate clauses: 7 of 39), which the roles
do not encode. One limit: brainVSS learned from fold channels that are about 95% right, so it trusts the channel only
partly; a reader trained to trust a better channel could gain more. This is the ceiling for the installed reader.

## What to improve

| Where | What | Why (from the counts above) |
| --- | --- | --- |
| Rules: which clauses become goals | Pasted script and slide lines, rhetorical questions, capability statements in role-play prompts | 31 of 44 goal type errors are goals with no label counterpart |
| Rules: inner wires | Type the things inside a goal by the same evidence as goal wires (and let the act hint reach them) | 67 of 111 wrong types are inner wires |
| Rules: reference candidates | Propose event and clause antecedents for "it"; person nouns ("girl", "nurse") as persons for "he/she"; idioms with no referent | 13-15 pronouns whose right word is no candidate |
| Rules: across sentences | A turn-level resolver over the session's entity registry that picks the earlier-sentence antecedent (number, person or group, role) | 19 pronouns stay wrong with a correct `outside` hint; `outside` cannot say which sentence |
| Rules: a new type | Rebuild the circuit for the type it takes (constraint, preference) | 5 goals with the label's type judged wrong |
| Hint heads | Not now: at most about one point under today's rules. Keep them off; retrain when the rules use them better | ceiling +1.3 points, pronouns 0 |
| Data | Judged goals and reference decisions keep coming from the judged 10% loop; the ref head needs cross-sentence targets (which earlier thing), not only `outside`, before it can help | the `outside` path above |
| brainVSS | Coordination scope and subordinate clauses in the reader (beam, selector), not the channel | 89 of 144 failures unchanged with a perfect channel |

## Files

| File | What |
| --- | --- |
| `oracle-hints.mjs`, `oracle-stats.json` | Builds the oracle hints into the readings (`syntax.combvss.*.jsonl`) |
| `judge-all.sh`, `judge.log`, `report.json` | Goals per tag, the judge (local Qwen through pworker, purpose `semantic-goal-oracle`), the loss report |
| `baseline.<tag>.jsonl` | The goals of each mode |
| `analyse.mjs`, `analysis.with.json`, `analysis.alone.json` | The rule paths above |
| `syntax-gold/build.mjs`, `channels.jsonl`, `gold.jsonl` | The gold channels of the 144 texts and the circuits they come from |
| `syntax-gold/{base,gold}/readers/` | The two brainVSS readings; `score.mjs`, `score.json` the store lookup |

## How to repeat

| Step | Command |
| --- | --- |
| Oracle readings | `node eval-results/2026-12-07-oracle-hints/oracle-hints.mjs eval-results/2026-12-07-segmenter-hints eval-results/2026-12-07-oracle-hints` |
| Goals | `SOP_GOAL_HINTS=with\|alone SOP_GOAL_HINT_PARTS=act\|ref\|act,ref node tests/benchmark/semantic-goal/run-baseline.mjs goals eval-results/2026-12-04-semantic-goal-1/sample.jsonl eval-results/2026-12-07-oracle-hints --reader combvss --tag <tag>` |
| Judge | `eval-results/2026-12-07-oracle-hints/judge-all.sh` |
| Rule paths | `node eval-results/2026-12-07-oracle-hints/analyse.mjs oracle-with-act oracle-with-ref oracle-alone-act` |
| Syntax ceiling | `node …/syntax-gold/build.mjs`; `node tests/benchmark/syntax/official/read-v4.mjs …/syntax-gold/base brainvss i/4` and the same for `gold` with `SOP_NLU_BRAINVSS_CHANNELS=…/syntax-gold/channels.jsonl`; `node …/syntax-gold/score.mjs` |

---

Up: [Semantic-goal layer](../../docs/semantic-goal/README.md) · Previous: [Segmenter hints](../2026-12-07-segmenter-hints/README.md)
