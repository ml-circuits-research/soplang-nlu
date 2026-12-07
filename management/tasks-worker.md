# Tasks for the data session

This file gives tasks to the parallel data session. The session answers in its own questions file; this file is
written only by the coordinator. Everything is written in `webmeet-dataset`; nothing is trained on evaluation texts.

## TASK-SG-HINTS-1 (2026-12-07): real examples for the segmenter's semantic-goal hints

**Why.** syntacticSegmenter now has three heads for the semantic-goal layer (act type per goal wire, where a pronoun
points, person or group of the referent; `soplang-nlu/eval-results/2026-12-07-segmenter-hints/README.md`). Their labels
come from the judged goal circuits of `semantic-goal/train/`. Two heads have too little data:

| Head | Labelled words now | What is missing |
| --- | --- | --- |
| Act type (20 wire types) | 17,821 words; but `correction` 0, `topic` 0, `declaration` 1, `suggestion` 2, `answer` 3, `commitment` 5, `acknowledgement` 7, `disagreement` 8, `agreement` 20, `opinion` 24, `intention` 32, `preference` 33 | at least 200 accepted goals of each rare type |
| Reference (antecedent word, none, outside) | 1,304 pronouns (477 in the same piece, 99 with no referent, 728 outside the piece) | at least 5,000 pronouns, most of them in long texts and stories (several sentences, several persons) |
| Person or group | 17,246 words | enough |

**Part A: rare act types.** From `semantic-goal/real-pending/` (training split only; never `real-pending-eval/`, never
`benchmark-1/`), and from the full oasst2 sessions on the training split as `soplang-nlu/tests/benchmark/semantic-goal/mine-types.mjs`
does, find user turns whose goals are of the rare types: a correction of an earlier request ("no, I meant …",
"actually make it …"), a topic switch ("by the way", "anyway", "back to …"), an answer to an assistant's question,
agreement, disagreement, acknowledgement, a suggestion, a commitment or offer, a declaration ("I accept", "I choose …"),
an opinion, an intention, a preference. Write their goal circuits by the rules of `soplang-nlu/docs/semantic-goal/`
(`form.md`, `goals.md`, the 20 types of `README.md`), judge them by the owner's scheme (local Qwen through pworker,
`SOP_LLM_URL=http://127.0.0.1:18080/u/qwen`, purpose `sop:semantic-judge`), and append only rows whose every goal is
accepted to `semantic-goal/train/<source>/` (`append-train.mjs --store <run>`). Every verdict goes to
`annotations/semantic-goal/judged/<run>.jsonl`; no side verdict files. Keep the row's context with the assistant's reply
as a `response:` message when the type needs it (answer, agreement, correction).

**Part B: references.** For real user turns of several sentences on the training split (stories, long prompts,
multi-turn oasst2 sessions), label every third-person pronoun and every "this"/"these"/"those" said alone with where it
points, as a new CSV column `refs` of the row (JSON: `{"<word index in the input>:<word>": "<word index of the
antecedent's head word> | none | outside | context:<turn>:<word index>"}`; word indices of `lib/syntax.mjs wordsOf`).
`none` = no referent ("it" in "it takes two hours"); `outside` = a referent not said in the session (the assistant's
unseen reply, the situation). The local Qwen judge first answers blind, then checks (the reference probe of
`local-wire-judge.mjs refs`); keep a label only when the probe and the check agree; the verdicts go to the store.

**Done when.** A READY note in the questions file with the counts per type and per kind of reference, and the files
changed (uncommitted, for review). The coordinator then rebuilds `hints-data.mjs` and retrains the heads.
