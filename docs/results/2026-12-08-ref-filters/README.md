[Home](../../README.md) › [Semantic-goal layer](../../semantic-goal/README.md) › Pronoun filters as demotions

# Pronoun filters as demotions (2026-12-08)

**Question.** On 1,751 hard pronoun decisions with an answer Qwen gave the same way in two orders, the rules were
right 54.4%. For 320 of them the right antecedent never reached the candidate list: a filter removed it, or no
mention had its head ([learning curve and ranker, Part 2](../2026-12-08-learning-curve-and-ranker/README.md#part-2-a-model-at-the-rules-decision-points)).
If the filters become demotions with a logged reason, and the bugs behind them are fixed, how many come back, and
what breaks? Kind: Reference.

**Answer in short.**

- **Replay of the 1,751 decisions: 54.4% → 55.6%** (953 → 973 right; 23 fixed, 3 broken). Of the 320 blocked
  antecedents, 151 now reach the list, and 22 are chosen.
- **On the 4,385 decisions of the later batches (b0005-b0014): 58.4% → 58.9%** (48 fixed, 23 broken). These were
  looked at while choosing which demotions to keep, so they are not a clean held-out check.
- **Fresh pool (seed 560944488, Qwen judge, no label route): no measurable change.** Only 19 of 855 goals and 2 of
  212 pronoun decisions differ from the rules before. Goals accepted 45.4% → 45.3% (388 → 387; only before 2, only
  after 1, sign test p = 1). Pronouns right 35.8% → 35.8% (76 of 212; both differing decisions are wrong in both).
  Wires plausible 73.3% → 73.0%. The fresh pool's pronouns are mostly not of the kinds fixed here.
- **Most blocked antecedents cannot be won back by demotion alone.** Making a filter a demotion means "take it when
  nothing fits". For most of them, something else fits, or "outside the text" is the right answer more often. The
  experiments below show it: letting "he"/"she" take any thing when no person fits lost 99 decisions and gained 48.
- **No learned person sign exists yet.** The segmenter's person head gives speaker, addressee, third or group, not
  person or thing, so it cannot say that "actress" or "gentleman" is a person. The rules use only syntax: a doer
  (subject, agent, a thing a clause describes) and the existing person signs. A learned person sign of nouns
  (for instance from the coreference corpora in `webmeet-dataset/corpus-annotations/`) is the open next step.

## Terms used here

| Term | Meaning |
| --- | --- |
| Replay | `experiments/decision-ranker/extract.mjs` reads the asking batches again with the current rules and matches every pronoun decision to Qwen's agreed answer. Right: the chosen candidate's head is the head of the answer; or the answer is "outside"/"none" and the rules chose nothing. |
| Candidate levels | `decide()` (`decisions.mjs`) now takes a level per candidate: fits; demoted (taken only when nothing fits); weak (logged, never taken); excluded (logged with the reason, never taken). |
| Doer | A subject, the agent of an action, or a thing a clause describes ("a lady who wants"). |
| A, B | A: the 1,751 decisions of batches b0001-b0004 (the finding). B: the 4,385 of b0005-b0014. |

## Changes (strategies/goal-rules, lib/goal-words.mjs)

| Change | Before | After | Example |
| --- | --- | --- | --- |
| Every filter logs a reason | A filtered mention was dropped in silence | `decide()` logs `demoted` and `excluded` with the reason, e.g. `week (number: singular for plural)` | |
| "he"/"she": a doer with no sign of a person, when a person is there | Removed | Stays, weighs 30 less | "The industrial designer discussed which options he preferred": the designer, no longer the expert |
| "he"/"she": a thing that is no doer, when no person is there | Removed | Weak (logged, not taken) | Measured: taking it lost 99, gained 48 |
| "they": a singular noun that is a doer | Removed (number) | Demoted: a kind or a group | "a superintelligent dolphin … They have found"; "A busy restaurant is counting how many customers they had" |
| "they": a singular noun that is no doer | Removed | Excluded, with the reason | "the decade … they", "a week … them": outside the text |
| Gender learned from an earlier binding | Removed | Demoted (the earlier binding may be wrong) | "When he had finished, he thanked her": the Tin Woodman again |
| A thing of the pronoun's own clause (principle B), a thing taken up by "it" for he/she, a person taken by he/she for "it" | Removed | Weak (logged, not taken) | Measured: taking them lost more than it gained |
| Apposition: a thing said with the pronoun with no linking word | Dropped by the reader of the circuit | The pronoun's first candidate | "Abraham Lincoln, he served as our 16th president"; "Oh, Angela Merkel, she's got the power" |
| A number before another noun, before a singular head noun (the "grandma" bug) | `quantity=100` made "my 100 year old grandma" plural, and "for" + a quantity of years made her a duration, so a time | The number is a describing word; she stays one person | Also "a 5 year wedding anniversary", "12 inch pipe", "1300 character limit", "180 degree rotation" |
| A compound of an irregular plural | "gentlemen" was singular (unknown word) | Plural, lemma "gentleman" (a known first part, a plural not ending in s) | "The gentlemen never offer their arms"; not "abdomen", not "parties" |

Possessives: the rules already let "his", "her", "its", "their" take the subject or a thing of their own clause (the
binding exclusions apply only to non-possessive pronouns). "The gentlemen never offer their arms" failed because of
the number bug above, not because of the clause.

No rule names a noun. The number change uses the noun/adjective counts of `lexicon/en.valency/pos.sop` to see that
the word after the number is a noun ("year", not "big").

## What was tried and not kept (replay, rules right)

| Variant | A (1,751) | B (4,385) |
| --- | --- | --- |
| Before | 54.4% | 58.4% |
| Same rules as levels (refactor check) | 54.4% (0 changes) | 58.4% (0 changes) |
| Every demotion taken when nothing fits | 49.2% | |
| + a non-doer may be taken by "he"/"she" | 53.1% (21 fixed / 43 broken) | 57.7% |
| + a thing of the own clause may be taken | 53.4% | 54.6% (5 / 171) |
| + a thing taken up by "it" may be "he"/"she" | 53.9% | 58.2% |
| A non-person doer weighs 20 / 30 / 40 / 60 less (instead of removed) | 54.9 / 54.7 / 54.5 / 54.5% | 58.4 / 58.7 / 58.6 / 58.6% |
| On top of the weight 30 less and gender demoted (54.7% / 58.7%): "they" may take any singular noun | 54.9% | 58.7% |
| … only a singular doer (kept) | 55.0% | 58.9% |
| + the number fix and "gentlemen", + apposition (kept) | 55.6% | 58.9% |
| A thing in a time phrase that is no time value demoted ("after the murder of Grace's fiancee") | 3 fixed / 3 broken over both | not kept (no gain) |
| **Kept, all together** | **55.6%** (23 / 3) | **58.9%** (48 / 23) |

## The 320 blocked antecedents (A), before and after

| Cause (first filter that fits the gold mention) | Before | Now in the list | Now chosen right |
| --- | --- | --- | --- |
| "he"/"she": person sign | 98 | 88 | 7 |
| No mention with that head | 100 | 4 | 4 |
| Number | 71 | 41 | 9 |
| Own clause | 25 | 15 | 1 |
| Other | 26 | 3 | 1 |
| **All** | **320** | **151** | **22** |

Most of the 88 "person sign" ones are now in the list but lose: in 61 a candidate with a sign of a person is there
and the noun meant has none ("her → actress" when Voltaire is there; "he → gentleman" when "a lady" is the
subject). Without a learned person sign of nouns, the rules cannot tell "actress" from "tragedy".

### Fixed (5 of 23, A)

- "Abraham Lincoln, he served as our 16th president …": he → Abraham Lincoln (apposition; before: outside).
- "I wrote a eulogy for my 100 year old grandma … she used to foster babies": she → grandma (before: outside).
- "They have found a creative way …" after "a superintelligent dolphin": they → dolphin (before: outside).
- "The gentlemen never offer their arms to ladies": their → gentleman (before: "three").
- "The industrial designer discussed which options he preferred": he → designer (before: expert).

### Broken (3 of A, and 2 of B)

- "The meal happened to be a make-believe tea, and they sat around the board": they → meal (Qwen: outside). The meal
  is a subject, so it may be a kind or group now.
- "it might be nice to have her along": her → outside (Qwen: Ellen).
- "its close proximity to his spine": his → operation (Qwen: Kim Il Sung).
- B: "A story is that he was playing a game of bowling …": he → story (Qwen: Sir Francis Drake). The story is a
  subject in the same sentence; with the weight 30 less it still beats a name two sentences back.
- B: "My 5 year wedding anniversary coming up, and I need to find a gift for my wife. She is …": she → anniversary.
  Before, the wrong plural of "anniversary" kept it out. Now both "my anniversary" and "my wife" have the weak sign
  "a thing of the speaker" and the subject wins (5 decisions of one text).

### The 26 "other" (A): what they are

- A reflexive whose antecedent is not the subject of its clause: "the inspiration you yourself bring to it, bottled
  up in your spirit and ready to infuse itself" (itself → inspiration).
- A pointing word inside the phrase it would mean: "a list like this", "little things like this".
- The head of the pronoun's own relative clause: "a hole where sand is moving through it" (a "where" clause; the rule
  is right for "all the litter they collected" but not here); "enough action he'll love it".
- A thing inside a time phrase: "after the movie, I would … research for it" (tried as a demotion: no gain).
- Doubtful answers: "Franchette … finds it hard" (it → Franchette), "a red square painted above it" (it → square).

### The 100 "no mention" (A): what they are

| Kind | Count | Examples |
| --- | --- | --- |
| The antecedent is said after the pronoun (cataphora, or "it" about what follows) | 37 | "In the course of her digging … Mistress Mary"; "It's a tough decision"; "His gimmick was that of a luchador" |
| Said before, but not as the head of a mention: in apposition, a possessive, a name or a compound | 53 | "Abraham Lincoln, he" (now fixed, 4); "Grace's fiancee … she"; "the singer Aurora … she" (the rules chose "singer", which is right: the measure matches heads only) |
| Qwen's answer is a long phrase whose last word is no mention's head | 12 | "very ordinary black hat", "large dinosaur sculpture green and yellow" |

The cataphora cases need a rule that looks forward (a pronoun at the start of a sentence whose subject comes later);
the apposition with a common noun ("the singer Aurora") is a measurement problem as much as a rule problem.

## Fresh pool (seed 560944488, 300 rows, 855 goals, 212 judged pronouns)

The "before" run is the h5 page's rules-alone run (the rules had not changed since). The "after" run reads the same
draw with the same cached syntax. Every differing goal was judged by the local Qwen judge (19 goals, priority 60,
purpose `sop:ref-filters`), no label route, no DeepSeek.

| Run | Wires plausible | Goals accepted | Pronouns right |
| --- | --- | --- | --- |
| Before (rules after h5) | 73.3% (2,269 / 3,095) | 45.4% (388) | 35.8% (76) |
| After (this page) | 73.0% (2,260 / 3,094) | 45.3% (387) | 35.8% (76) |

Paired (`compare-variants.mjs`): goals differing 19, only before accepted 2, only after 1, both 8, neither 8, sign
test p = 1. Pronoun decisions differing 2, neither right in either run ("it" in "you said for a minus sign it takes
360 degrees": bit → rotation; "turn him into her idea": lesbian → story). Most differing goals change because of the
number fix ("12 inch pipe": `quantity=12` → `property="12"`). One loss is a user's typo: "list 10 Washington-state
coffee roaster" lost `quantity=10` (singular noun after the number).

## Decision proposal

Keep the changes: the replay gain is small but real on the decisions that motivated it (+20 on A, +25 on B), the
fresh pool does not move, and every filter now says why a candidate lost. The next step for pronouns is a learned
person sign of nouns (the 61 "person sign" losses and most "he"/"she" outside cases), and a forward-looking rule for
cataphora. The verdicts of this run are in `webmeet-dataset/semantic-goal/verdicts/` and are left for the loops to
commit (they own those files).

## How to repeat

| Step | Command (from `soplang-nlu/`) |
| --- | --- |
| Replay | `cd experiments/decision-ranker && node --import ./hook.mjs extract.mjs $SOP_NLU_LOCAL_DATA/semantic-goal/ref-filters/<name>.jsonl` (`before.jsonl`: the rules before; `after2.jsonl`: these rules) |
| Score and compare | `node experiments/ref-filters/score.mjs <before.jsonl> <after.jsonl> --batches b0001,b0002,b0003,b0004 [--examples 5]` |
| Fresh pool | copy `draw.jsonl`, `build.json` of `$SOP_NLU_RUNS/2026-12-08-hints5-off-semantic-goal-official-fresh-s560944488` to a new folder; `run-official.mjs read`, `judge --max-usd 0 --no-labels yes` (SOP_LLM_URL=http://127.0.0.1:18080/u/qwen SOP_LLM_PURPOSE=sop:ref-filters SOP_LLM_PRIORITY=60), `score --no-labels yes`; `compare-variants.mjs <before> <after>` |
| Tests | `node --test tests/goal-ref-filters.test.mjs` |

Run folder: `$SOP_NLU_RUNS/2026-12-08-ref-filters-semantic-goal-official-fresh-s560944488` (results.json; no README,
no publish).

---

Up: [Semantic-goal layer](../../semantic-goal/README.md) · Previous: [Segmenter hints h5](../2026-12-08-segmenter-hints-h5/README.md)
