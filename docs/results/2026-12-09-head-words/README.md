# Head words of the goals (2026-12-09)

The gold metrics pair a predicted goal with a gold goal only when both have the same head word (the `concept` of the goal wire) and the same act family. In short turns most errors are not wrong goal counts: the count is right but the head word differs. This page sorts those differences into classes and fixes the general ones.

Method, as in [goal segmentation](../2026-12-09-goal-segmentation/README.md):

- Rules were built on dev-a (training rows with accepted goals written by Codex or Qwen) and checked on dev-b.
- The gold set was read in aggregate only.
- 3 new fresh draws were judged (seeds 618204733, 904417251, 337560918; 736 distinct rows) through pworker's `judge`.

## Classes on dev-a

There are 669 dev-a turns where the rules give as many goals as the label. In those turns, gold and rules goals were paired in order, and 272 pairs have different head words.

| Count | Class | Example (label <> rules) |
| --- | --- | --- |
| 76 | The label's goal wire has no concept; its head is its theme or topic | "Is there any way to add color to the text?": label `query theme=$q1` <> rules `concept="way"`; "Is Platon from Athens?": label no concept <> rules `concept="be"` |
| 40 | Unrelated heads: another goal or another reading | "Why are oxides generally insoluble?": insoluble <> generally |
| 28 | A framing verb is the rules' head; the label's head is the verb inside | "I need to buy a new one": buy <> need; "I was wondering if you have …": have <> wonder; "Sorry, I meant how do I create …": create <> mean |
| 24 | Copula: "be" against its complement | "Where is the best place to store potatoes?": place <> be |
| 23 | Word form | "Thank you": thanks <> thank (17 of the 23); spelling ("summarise", "quantfy") |
| 23 | The label's head is a word inside the rules' goal | "What type of bass should I buy": buy <> type |
| 20 | Phrasal verb with its linking word | "come up with": come-up-with <> come-up (4); look-for, expand-on, stand-for <> look, expand, stand |
| 13 | Different act family | "Good morning!": greeting <> morning |
| 12 | Light verb ("have", "go", "get") against its noun | "do you have any suggestions": suggestion <> have; "how would I go about making": make <> go |
| 5 | Compound words | open-source <> source, half-life <> life |
| 2 | The label's head is a framing verb | "i need to know …": need <> know |

The two biggest classes contradict the settled conventions (docs/semantic-goal/form.md):

- **No concept on the goal wire (76).** Settled case 27 says a "be" that states only a place, a time or that something exists is `concept="be"`. The rules follow that rule; these labels break it.
- **Copula (24).** The labels are mixed. The convention decides, not a rule.

So those labels were left as they are, and no rule was changed for them.

## Switches (group heads, `SOP_GOAL_HEADS=on/off`)

| Switch | What it does | Default |
| --- | --- | --- |
| headthanks | "thank you" is `concept="thanks"` (form.md: a word that exists only in the plural keeps its form); `agent=user recipient=assistant` stay | off: the goal checker reports "thanks" as an invented word when the input says "thank you" |
| headphrasal | A linking word right after a phrasal verb's particle joins the verb, and what it links becomes the theme: "come up with a title" gives `concept="come-up-with" theme=…` (settled case 3) | on |
| headwrap | Wrapper rows marked `switch=headwrap` in `webmeet-dataset/lexicon/en.goal/wrappers.sop`. "need to" (only when "need" has no object of its own) gives `modality=necessity`. "wonder if/…" and "I mean …" also count. The clause inside becomes the goal. | off |

## Results

| Measure | before | headthanks | headphrasal | headwrap | defaults after |
| --- | --- | --- | --- | --- | --- |
| dev-a segmentation F1 | 67.3 | 68.3 | 67.4 | 67.5 | 67.4 |
| dev-b segmentation F1 | 62.3 | 62.8 | 62.2 | 62.1 | 62.2 |
| gold segmentation F1 | 47.6 | 47.7 | 47.8 | 47.7 | 47.8 |
| gold frame-role F1 | 58.4 | 58.4 | 58.8 | 58.1 | 58.8 |
| gold exact goals | 6.9% | 6.8% | 6.8% | 6.9% | 6.8% |
| gold act type | 83.5% | 83.6% | 83.6% | 83.6% | 83.6% |
| fresh draws: rows changed | | 2 | 33 | 30 | |
| judged accepted among differing goals (links ignored) | | 2 -> 2 | 1 -> 3 | 4 -> 3 | |
| judged rows better / worse (links ignored) | | 0 / 0 | 2 / 0 | 0 / 1 | |

**Exact goals fall** by one gold goal (6.9% -> 6.8%) with headphrasal, while the head-word pairing and the frame roles improve. headthanks alone also loses one exact goal: with the roles kept, it no longer equals its gold goal exactly. A first version of headthanks dropped the agent and recipient, as in the form.md example. It kept exact goals at 7.0%, but the judge rejected one of its two goals ("the thanking agent is user"). The second version keeps the roles, and the judge accepts both. It still stays off: the goal checker (`validateGoals`) reports "thanks" as an invented word when the input says "thank you", which makes seed row 20 ("Great, thank you!") fail the check. The 17 dev-a labels that write "thanks" for "thank you" fail it too. The owner should decide whether the checker accepts "thanks" for "thank you" or the convention stays "thank".

**headwrap** helps dev-a and hurts dev-b. On the gold it lowers frame-role F1. On the draws it changes act types: "i need to prepare a tender" goes from desire to task, against form.md, where the user's "need" for their own action is a desire. It stays off.

## Examples (fresh draws)

| Text | before | after | Verdict |
| --- | --- | --- | --- |
| "Thank you. So, then, is a chicken breast …" | `concept="thank" agent=user recipient=assistant` | `concept="thanks" agent=user recipient=assistant` | accepted both |
| "I own a shop … I want the player to start …" (phrasal verb with its linking word) | the verb and its particle, with a linked role | one verb with the linking word, the thing as theme | accepted both |
| "hmm I like making plans because …" (phrasal) | rejected | accepted | better |

## Open

| Item | Note |
| --- | --- |
| "thanks" for "thank you" | Checker and labels disagree; headthanks is ready behind its switch once decided. |
| Labels without a concept | 76 dev-a pairs follow no settled case; the dataset should be corrected to case 27 (this also lowers the dev scores of rules that follow it). |
| Verbs with a linking word but no particle | "look for", "expand on", "stand for": the labels join them, form.md does not say. Needs an owner decision before a rule. |
| Framing verbs | "need to", "wonder if": the labels disagree among themselves and the act type changes; decide the convention first. |

## Files

| File | Content |
| --- | --- |
| `strategies/goal-rules/clauses.mjs`, `switches.mjs` | the switches |
| `webmeet-dataset/lexicon/en.goal/wrappers.sop` | the `switch=headwrap` rows and the `bare=yes` condition |
| `tests/goal-segmentation.test.mjs` | unit tests |
| `local-data/soplang-nlu/semantic-goal/goal-seg/` | `heads-dev*.txt`, `run-draw3.sh`, `judged/req3/`, `judged/union.h*.jsonl` |
| `local-data/soplang-nlu/semantic-goal/gold/metrics/heads*.json` | gold metrics |
| `$SOP_NLU_RUNS/2026-12-09-heads-semantic-goal-official-fresh-s<seed>/heads/` | readings per switch |

---

Up: [Results](../README.md)
