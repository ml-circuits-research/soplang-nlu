// The switches of the 2026-12-08 rules stack (docs/results/2026-12-08-rules-stack): small fixes, each measured alone
// too small to show, measured together. A switch is on when SOP_GOAL_<NAME>=on, off when =off; unset, it follows
// SOP_GOAL_STACK (on/off) and then its default here.
//   timekind    the time and physical classes of the noun kind head (nounkind.py, timekind.pt): a thing read as a time
//               after a linking word or as a later complement is a time (a duration after a row that allows it); "on"
//               + a physical thing after a thing is a place, not the topic
//   discourse   discourse phrases of sequences.sop (mark=discourse: "in this case", "on the other hand") become nothing
//   implicit    the implicit-parts head fills a missing doer/object (implicit.mjs; p >= 0.9, the noun kind must fit)
//   forpurpose  "for" + a thing is the purpose only when the thing is an action word (a gerund or a verb form); else the
//               row's first candidate as before 2026-12-08 (linking.sop condition thing_action)
// Defaults after the measurement (2026-12-08, results page): timekind and discourse on (stack without forpurpose 35 -> 41
// goals accepted among the differing goals of 4 fresh draws, rows 17 better / 8 worse, p 0.11, +6 ms a turn); implicit
// off (few rows, doubles the reading time); forpurpose off (95 -> 94, rows 13 / 15).
// The 2026-12-09 bug batch (docs/results/2026-12-09-agy-bug-batch; bug numbers of semantic-goal-agy-proposal.md
// section 3):
//   shownreply   B2: after a shown reply (a response text before the turn) a reaction points at the reply's main thing,
//                or at concept="reply" possessor=assistant with no inferred marks (settled case 30)
//   timevalue    B3: a counted thing ("3 people", "2 miles") is a time value only when it is a time point (time words,
//                the time class of the noun kind head), not for any number with a noun
//   standing     B4: only the user's and the system's constraints, profiles and preferences stay in force (not the
//                assistant's)
//   copulaall    B5: "be" keeps all its complements and all conjuncts ("pros and cons", "a teacher and a writer")
//   verbwords    B6: a verb slot of several words: auxiliaries before it go to the auxiliaries, the words after it to the
//                modifiers (a particle there makes a phrasal verb), never dropped
//   keeplinking  B7: a marker that is not in linking.sop gives theme (logged), never drops the phrase; new linking rows
//   lastline     B8: a short last line ("No markdown", "JSON format") is not a heading; a heading needs content after it
//   examplelayout B9: a piece after "like"/"such as" is an example attachment only when it is quoted, a list item or
//                on a new line
//   contextmerge B10: a context paragraph that continues a response or system message (a list item, or after a line
//                ending with a colon) is part of that message, not a request
//   turndecay    B11: a candidate of an earlier turn decays by turns (and the sentences of the pronoun's own turn), not
//                by every sentence in between
//   possessordef B12: "my sister" … "my sister": a thing with a possessor binds to an earlier one with the same possessor
//   namesubset   B13: "Anna" binds an earlier "Anna Smith" (its words a part of the earlier name); a name with slots binds
//   dotted       B16: a word joined by "." to the next with no space ("p5.js") is one word, never a plural; "i.e.",
//                "e.g." become nothing
export const BUGS = ['shownreply', 'timevalue', 'standing', 'copulaall', 'verbwords', 'keeplinking', 'lastline', 'examplelayout',
  'contextmerge', 'turndecay', 'possessordef', 'namesubset', 'dotted']
// Defaults after the measurement (2026-12-09, results page): every bug fix on except lastline (its kept last lines were
// mostly answer options and "yes or no", read as goals the judge rejected). Fresh draws (3 x 270 rows) 49 -> 61 goals
// accepted among the differing goals, rows 17 / 12 (p 0.46); 150 context rows with a shown reply 52 -> 66, rows 18 / 6 (p 0.02).
// 2026-12-09 linking-role scorer (docs/results/2026-12-09-linking-role-scorer; linkscore.mjs):
//   linkscore    where a linking.sop row leaves several roles open (may=), a small learned scorer chooses among them
//                instead of the first; it never adds a role the row does not allow. On by default after the measurement
//                (2026-12-09, results page): 3 fresh draws, 734 distinct rows, 101 -> 121 goals accepted among the differing
//                goals, rows 32 better / 13 worse (p 0.007); held-out accuracy on the links answers 66.5% (first) -> 87.1%
//   linkroles    the roles the links answers give often and linking.sop lacked, appended to may= (rows <id>.v2 with
//                switch=linkroles: "on"/"with"/"for" + theme, "of" + unit, "as"/"like" + standard, "by" + agent, ...;
//                docs/results/2026-12-09-linking-roles-table); "of" + unit turns "two slices of cake" into the cake with
//                unit="slice"; "through" + a means keeps relation=through
//                On by default after the measurement (2026-12-09): held-out share of all linking decisions right 56.7% ->
//                71.8% (by text), 52.3% -> 64.6% (real-text-qa); 3 new fresh draws, 733 distinct rows: 60 -> 79 goals accepted
//                among the differing goals, rows 27 / 12 (p 0.024). The installed scorer (model.json) is the one trained on
//                the new lists (m2); with linkroles off it still chooses only among the old lists' roles.
// 2026-12-09 goal segmentation (docs/results/2026-12-09-goal-segmentation): how many goals a turn holds. One group
// switch, goalseg (SOP_GOAL_GOALSEG=on/off), over the fixes below; a single switch overrides it.
//   segfragment  a fragment with no thing that holds a clause ("What if Sam made his own CLU?") is that clause's goal
//                (before: no goal); a piece of one describing word ("Nice!", "Funny.") is an expressive (before: none)
//   segreaction  a fragment of discourse words only, tied to the clause after it ("Thank you, can you …?") gives its
//                expressive goal (before: lost)
//   segcrash     a repaired linking word ("put in …") no longer throws in the linking-role scorer (the whole clause was lost)
//   segmaterial  pasted material: a colon with no space after it ("Rewrite in English:Dear …", "code :import os"),
//                blocks of code found line by line and joined, a long text before a short closing instruction line
//   segoptions   answer options labelled with letters ("A. …", "b) …") are a list like numbered ones
// Defaults after the measurement (2026-12-09, results page): all on except segfragment. With segfragment off: gold
// segmentation F1 47.4 -> 47.6; 3 fresh draws (736 distinct rows, 15 differ) 16 -> 29 goals accepted among the differing
// goals, rows 8 better / 2 worse (p 0.11). segfragment alone: gold 47.4 -> 47.3 (5 more goals, none in the gold), judged
// accepted 10 -> 10 (its new goals are single goals by the judge's goal verdict, 13 rows / 1, but most fail on a wire).
export const SEG = ['segfragment', 'segreaction', 'segcrash', 'segmaterial', 'segoptions']
// 2026-12-09 goal segmentation, step 2 (same results page): several goals inside one sentence. Group switch goalseg2
// (SOP_GOAL_GOALSEG2=on/off); a single switch overrides it.
//   segcoord  asked things joined under one request or question verb ("explain what X is, and how Y …") are one goal
//             each, the verb repeated (before: one goal holding all)
//   segfacts  facts joined in one sentence: "while"/"whereas" between two statements, a relative clause after a comma
//             (", which …", ", who …"); each is a statement goal of its own (before: a part of the other goal)
//   segif     "if" + a plain fact (no modal, not "were"/"had") before a "how many"/"how much" question is a statement
//             goal of its own, given to the question (before: the question's condition)
// Defaults after the measurement (2026-12-09): segfacts on, segcoord and segif off. Gold segmentation F1 47.6 with each
// (segfacts: one more predicted goal, none matched); dev-a 67.2 -> 67.3 (segfacts), 67.2 (segcoord), 66.9 (segif: the
// dev labels mostly keep the "if" fact inside the question); 3 new fresh draws (733 distinct rows): segfacts changes 6
// rows, judged 2 -> 8 goals accepted among the differing goals, rows 4 better / 0 worse (p 0.125, same with links
// ignored); segcoord changes 1 row, worse; segif changes none.
export const SEG2 = ['segcoord', 'segfacts', 'segif']
// 2026-12-09 head words (docs/results/2026-12-09-head-words): the concept of the goal wire. Group switch heads
// (SOP_GOAL_HEADS=on/off); a single switch overrides it.
//   headthanks  "thank you" is concept="thanks" (before: concept="thank"); agent=user recipient=assistant stay
//   headwrap    wrapper rows of lexicon/en.goal/wrappers.sop marked switch=headwrap: "need to" (the verb with no object of
//               its own), "wonder if/what …", "I mean …": the clause inside is the goal ("I need to buy a new one": concept="buy"
//               modality=necessity; before: concept="need")
//   headphrasal a linking word right after a phrasal verb's particle joins it ("come up with": "come-up-with"), what it
//               links becomes the theme (before: "come-up" and a linked role)
// Defaults after the measurement (2026-12-09, results page): headphrasal and headthanks on (headthanks since the goal
// checker accepts a head word that is an inflected or derived form of a said word: "thanks" for "thank you");
// headwrap off (dev-b down, act types against form.md).
export const HEADS = ['headthanks', 'headwrap', 'headphrasal']
// 2026-12-09 goal types (docs/results/2026-12-09-goal-types): the goals below the flexible level (wrong type, or a
// piece that is no goal). Group switch types (SOP_GOAL_TYPES=on/off); a single switch overrides it.
//   typeasks      a piece that opens with a question word asks without a question mark ("how to bake bread"); a
//                 declarative clause that opens such a piece and ends with "?" is a question (before: info)
//   typething     a thing that is the whole request text ("Python code for a rotating square") asks for it: query
//                 (before: info unless known)
//   typewish      "would like" is a wish like "want": a desire, or the request said as a wish (before: task "like")
//   typeabsolute  a nonfinite clause with its own subject ("1 being the worst") is a statement, not a request
//   typebe        "be" + a describing word as a command beside another request ("Be concise") is a constraint
//   typerulemain  a request with a verb of rules is a constraint only when another request of the text is no rule
//   typefiller    a hesitation sound or a single letter said alone ("ahh", "mhmh", "k") is no goal
//   typemarker    a marker line in capitals between dashes or other separator marks ("—BEGIN RESPONSE—") is a
//                 heading of its own and no goal; a one-word heading that is no verb ("Hypothetical :") is no goal
//   typewishrule  a wish whose wanted clause has a thing as its doer ("I want it to have few spoilers") is a constraint
//   typerole      "Pretend you are an expert" beside another request is a constraint (a role given to the addressee)
export const TYPES = ['typeasks', 'typething', 'typewish', 'typeabsolute', 'typebe', 'typerulemain', 'typefiller', 'typemarker', 'typewishrule', 'typerole']
// Defaults after the measurement (2026-12-09, results page): typeasks, typething, typewish, typeabsolute and typemarker
// on (gold segmentation F1 47.9 -> 48.9 with these, goal type agreement up; 3 fresh draws judged on the differing goals,
// rows better / worse at the flexible level, accepted minus rejected: 41 / 12 for all ten); typebe, typerole, typefiller
// changed 0-1 fresh rows (no evidence), typerulemain lowered the gold type agreement, typewishrule lost 2 rows / 0.
const TYPES_ON = ['typeasks', 'typething', 'typewish', 'typeabsolute', 'typemarker']
// 2026-12-09 learned goal scorers (docs/results/2026-12-09-learned-goal-split-type; goalscore.mjs):
//   goalsplit   at the rules' segmentation points (coordinated asked things, "while"/"if" facts, comma relatives,
//               coordinated things, discourse words, pieces read as things/fragments/expressives, a reaction before a
//               request) a small learned model cuts or joins, instead of the rules' fixed choice
//   goaltype    the type of a goal: a small learned model chooses among the types the kind table allows for the mood
//               (request: task/query/constraint; question: query/task; statement: info/profile/opinion/intention/
//               constraint; a thing alone: query/info), where the cue rules did not rebuild the goal
// 2026-12-09 lost words (docs/results/2026-12-09-lost-words): words the user said with meaning that no goal holds (the
// largest cause below the normal level). Group switch lost (SOP_GOAL_LOST=on/off); a single switch overrides it.
//   relcoord   a relative or linked clause on a thing made of coordinated clauses ("a program that takes points and
//              returns the path"): each clause hangs on the thing (before: both clauses were lost)
//   thanksfor  "Thanks for the answer", "Thank you for helping me": the thing or action after "for" is the expression's
//              topic (before: lost, and the topic was the reply to be found)
//   coordrel   a clause hanging on things joined by "and"/"or" ("courses or books which can help me") holds for each
//              thing; with "or", a linking word + a thing too (before: both were lost)
//   copulamod  "Which statement is true?": a describing word said of the asked thing is its property (before: lost)
// Defaults after the measurement (2026-12-09, results page): copulamod on (judged rows at the normal level 4 better / 0
// worse on two draws; gold unchanged); relcoord, coordrel, thanksfor off. relcoord and coordrel keep many more words
// (dev-b lost content words 319 -> 206 and -> 286; gold frame F1 58.9 -> 59.2 with relcoord, references 53.3 -> 54.2%),
// but the clauses they keep bring wrong references and the judged normal level does not rise (relcoord rows 3 / 6,
// coordrel 4 / 2, thanksfor 0 / 3).
// Measured again 2026-12-11 on the new defaults (results page): coordrel on (judged normal rows 4 better / 1 worse, flexible
// flat, gold references and linking roles up, controls 14 / 14); relcoord and thanksfor stay off.
export const LOST = ['relcoord', 'thanksfor', 'coordrel', 'copulamod']
// 2026-12-10 reference scorer (docs/results/2026-12-09-reference-scorer; refscore.mjs):
//   refscore   at a pronoun decision, a small learned scorer chooses among the rules' own options (the candidates not
//              excluded, and "outside the text") instead of the heaviest; hard exclusions stay. Off until measured.
//   refscoretie  like refscore, but the scorer only breaks ties: it decides among options that stand equal in the rules
//              (same level and weight as the rules' choice), never overrides a reason, never says "outside the text".
//   strandedask "What is it a school of?": a question word a stranded linking word points back to is asked in that
//              place ("it is a school of [asked]"), not the thing the subject is (external-fails case coqa-zen-school).
//   pronounword an object pronoun that is never possessive ("us", "me", "him", "them") before a thing's head ("what us state") or joined to a thing
//              with no linking word ("mercy mercy me") is a word of the thing, not the user or a reference.
//   afterstatement after an unseen reply to a turn that only stated things ("The bridge collapsed." … "When did that
//              happen?"), "this"/"that" alone may mean that turn's latest clause, not the reply (an acknowledgement)
//   rootgap    fill.mjs never infers the object of a clause hanging on the goal's own wire as that wire ("the first
//              woman to be canonized": theme=$g1 made the circuit invalid, goal-referred); the role stays open.
export const STACK_DEFAULTS = {timekind: true, discourse: true, implicit: false, forpurpose: false, linkscore: true, linkroles: true, ...Object.fromEntries(BUGS.map(b => [b, b !== 'lastline'])), ...Object.fromEntries(SEG.map(b => [b, b !== 'segfragment'])), ...Object.fromEntries(SEG2.map(b => [b, b === 'segfacts'])), ...Object.fromEntries(HEADS.map(b => [b, b !== 'headwrap'])), ...Object.fromEntries(TYPES.map(b => [b, TYPES_ON.includes(b)])), goalsplit: false, goaltype: false, refscore: false, refscoretie: false, strandedask: true, pronounword: true, rootgap: true, afterstatement: true, ...Object.fromEntries(LOST.map(b => [b, b === 'copulamod' || b === 'coordrel']))}
// 2026-12-10 external fails (docs/results/2026-12-10-external-fails; tests/benchmark/semantic-goal/external-fails): the
// failures the nlu-demo session reported. Group switch extfail (SOP_GOAL_EXTFAIL=on/off); a single switch overrides it.
//   arithop    "12 plus 37", "92 minus 13", "22 times 7", "1 + 1": the operation (concept add/subtract/multiply/divide)
//              with its operands as ordered themes; "what is"/"how much is" an operation asks the operation; a
//              fragment that is only an operation ("but one plus two?") takes nothing from the earlier clause
//   numargs    "the average of 7, 11 and 24": two or more bare numbers (or an operation) after "of" are the thing's
//              ordered themes (before: possessors); one number alone ("mid of 2024") is left as it was
//   singular   "an atlas": a noun whose only dependent is "a"/"an" is one, in its written form (before:
//              concept="atla" quantity=several), when the shortened form is no known word
//   whosubject a clause that opens the piece with a question word as its subject asks, with or without "?" ("who
//              painted the night watch"; before: a statement)
//   validwires no atom as a describing word (property=user/assistant becomes possessor, property=asked is left out); a
//              thing that points back at its own goal loses that slot (settled case 2; a wish wire beside the goal,
//              reached through given=, keeps its theme); an empty wire is left out with the slots pointing at it
//   insitu     a thing asked by "which"/"what" and tied by a linking word ("in what year did …", "fixed to what molecule")
//              is `asked` in that role, and a statement around it asks (before: the noun as a plain value); not in a
//              piece with "what if"
//   strandedend a linking word left at the end of a wh-question ("where does the water … come from") holds `asked`
//              in its role (source), when the action has no answer slot yet (before: dropped)
//   blank      a gap to fill ("is called ____") is `asked`, and the statement around it asks; "the capital of france
//              is ____": the thing itself is asked; a blank is no code mark (pieces.mjs)
export const EXTFAIL = ['arithop', 'numargs', 'singular', 'whosubject', 'validwires', 'insitu', 'strandedend', 'blank']
Object.assign(STACK_DEFAULTS, Object.fromEntries(EXTFAIL.map(b => [b, true])))
// 2026-12-11 external fails, second batch (docs/results/2026-12-10-external-fails, section 2026-12-11): group switch
// extfail2 (SOP_GOAL_EXTFAIL2=on/off); a single switch overrides it.
//   askedtime  "What day does the shop open?", "It was published what year?": a "what"/"which" noun that the time class
//              (nounkind.mjs timeAt) reads as a time is `asked` in the time role, like "what time"; a statement around it
//              asks (before: the noun became the goal with the action as its property, or a statement)
//   ordergiven "The bell rang before the gate opened." … "Which event happened first?": a question whose action carries
//              a word of order (first, last, earlier, later, …) and shares nothing with the context keeps, by `given`,
//              the user's latest earlier statement with a before/after edge (before: the edge was lost)
// On by default after the measurement (2026-12-11, results page): suite reported 51 -> 55 of 99, contrasts 48 -> 52 of
// 58, older cases unchanged; gold identical; dev-a, dev-b and the paired 2026-12-08 draw unchanged (the first askedtime
// also took "how many hours" as a time: 8 dev goals worse, now excluded).
export const EXTFAIL2 = ['askedtime', 'ordergiven']
Object.assign(STACK_DEFAULTS, Object.fromEntries(EXTFAIL2.map(b => [b, true])))
// 2026-12-11 external fails, third batch (docs/results/2026-12-10-external-fails, section "third batch"): group switch
// extfail3 (SOP_GOAL_EXTFAIL3=on/off); a single switch overrides it.
//   phrasaltime a linking word of time right after a phrasal verb's particle ("went out after the music stopped",
//               "stayed up until midnight") is not joined to the verb (headphrasal) when it opens a clause or its only
//               role is time: it keeps its time role and its before/after relation (before: concept="go-out-after")
//   sofar      the row "so far" of sequences.sop (switch=sofar): the time up to now, time=$t with concept="now"
//              relation=until, as an adverb of a clause that is no copula and not before a linking word or a particle
//              ("summarize the discussion so far"; before: manner="far"); "so far from", "so far away", "is so far" stay
//   fragsearch a search-style fragment that holds no thing as its theme ("how much for a passport in the philippines",
//              "when boy meets girl waiting for a star to fall"), opens its turn and has no earlier goal to continue gives
//              a goal of what it holds: a clause held by a linking word (not "if"), the amount asked ("how much"), or,
//              when the piece asks, the first thing; not with "what if" or discourse words (before: no goal). A
//              narrower segfragment (that one also made one-word reactions expressive and applied in any turn).
//   titleowner "How many People's Choice Awards did …": a name of several capitalised words owned by one capitalised
//              word right before "'s" is one name; the owner's articles or question run ("how many") go to it (before:
//              possessor=$q concept="person" quantity=asked); not in a text in title case or capitals
// On by default after the measurement (2026-12-11, results page): suite reported 56 -> 63 of 99 (no goal 7 -> 3),
// contrasts 58 -> 66 of 71, the older cases and all controls unchanged; gold identical; dev-a 3 rows and dev-b 2 rows
// change, all read as better; the paired 2026-12-08 draw changes 1 row (phrasaltime), judged (judge-devin) 3 -> 4 goals
// accepted of 5, the changed goal itself rejected both ways.
export const EXTFAIL3 = ['phrasaltime', 'sofar', 'fragsearch', 'titleowner']
Object.assign(STACK_DEFAULTS, Object.fromEntries(EXTFAIL3.map(b => [b, true])))
// 2026-12-11, owner decision (form.md, settled case 31): single switch askedwire (SOP_GOAL_ASKEDWIRE=on/off)
//   askedwire  a noun a question word asks about ("Published in what year?", "which city did she move to") is a query
//              wire with `identity=asked` in its role (`time=$q1`, `@q1 semantic-goal.query concept="year"
//              identity=asked`) instead of a bare `asked` that lost the noun; a noun that only names the role ("what
//              time", "which place") keeps `asked`
STACK_DEFAULTS.askedwire = true
// 2026-12-11 role errors (docs/results/2026-12-10-external-fails, section "role errors"): the three most common classes of
// the judge's role verdicts. Group switch roles (SOP_GOAL_ROLES=on/off); a single switch overrides it. Off until measured.
//   hearer      the one person after a verb of telling, giving or showing (verbs.sop hearer=yes: "I can tell you that
//               …", "tell me about X", "send them") is the recipient, not the theme
//   timespan    a thing the time class reads as a time ("the end of the lease", "seconds", "a week", "the life of the
//               vehicle") after at/in/within/over/during/for/after/before/until is time, not location; "in terms of" is
//               the topic (linking.sop row, read whole)
//   fillerwords "etc", "and so on" are dropped; an intensifier kept as a describing word or manner ("truly",
//               "indeed", "especially") is emphasis=strong on the wire, never a property
export const ROLES_SW = ['hearer', 'timespan', 'fillerwords']
// Defaults after the measurement (2026-12-11, results page): hearer and timespan on (paired draw, judged accepted among the
// differing goals, flexible 28 -> 29 of 31 and 26 -> 28 of 29-30, normal 12 -> 13 and 12 -> 14, rows 1/1 and 2/1 flexible,
// 1/0 and 2/0 normal; gold identical; controls hold); fillerwords stays off (flexible 46 -> 43 of 51, rows 1/2: "etc" and
// "truly" are fine, but the intensifier rows changed wires the judge then rejected).
// 2026-12-11 missing words (docs/semantic-goal/experiments.md, classes of the judge's "missing" wires): single switches
//   indefhead   "everything", "something else", "someone": the wire has the head the compound word says (concept="thing"
//               / "person", lexicon head=V) instead of a bare quantity the judge calls a wire with no head word
//   particular  "especially", "particularly" are focus=particular (particularizing focus particle) on the wire they bear
//               on, not a property word
export const MISSING_SW = ['indefhead', 'particular']
// Measured 2026-12-11 (paired draw, judged accepted among the differing goals): particular on (flexible 11 -> 17 of 18, normal
// 2 -> 6, rows 1 / 0; gold and controls identical); indefhead stays off (flexible 47 -> 42 of 59, rows 1 / 4; normal 17 -> 18).
STACK_DEFAULTS.particular = true
STACK_DEFAULTS.hearer = true
STACK_DEFAULTS.timespan = true
// 2026-12-11 relative gap (docs/semantic-goal/experiments.md): the role of a relative clause's gap ("a consultancy that has
// supported X") points back to the thing that holds the clause, as agent, theme or the linking word's role (settled case 2).
STACK_DEFAULTS.relgap = true
// 2026-12-11 meaning conservation B6 (docs/results/2026-12-11-meaning-conservation): with the guard fixed (B1) the clauses of a
// relative clause made of coordinated clauses are kept with relcoord off too, but as a `topic` of the thing (the fallback for
// the linking word "that"); relcoord puts them under `property` with the gap role (settled case 2). Factorial guard x
// relcoord x relgap on dev-a/dev-b and gold: clause recall identical (dev-a 90.6%, on a thing 97.2%), gold frame F1 and
// references identical within 0.1; 25 dev rows change, all in the form of case 2. relcoord on.
STACK_DEFAULTS.relcoord = true
// 2026-12-11 wrong references of the paired total (docs/semantic-goal/experiments.md): single switches in references.mjs
//   namevalues  a name said with a number (a version or model: "Windows 95", "Windows 3.1") binds an earlier same name
//               only when its numbers are the earlier name's; namesubset had bound every name with slots to the first
//               one ("compared to Windows 3.1" became Windows 95). Describing words do not count ("the new X" is X).
//   pairdoers   "they" as the two persons said last takes only doers (a subject, an agent, a thing a clause describes),
//               not names said as a place, a companion or a marker ("selling in the US", "compete with Tesla",
//               "END RESPONSE … BEGIN QUESTION")
// On by default after the measurement (2026-12-11): paired 2026-12-08 draw, 3 rows change, judged (judge-devin, rules
// ce7ef15a1c83) flexible 12 -> 12 of 12, normal 4 -> 7, rows 2 better / 0 worse; gold and the suite identical.
STACK_DEFAULTS.namevalues = true
STACK_DEFAULTS.pairdoers = true
// 2026-12-11 meaning conservation (independent audit; docs/results/2026-12-11-meaning-conservation): fixes of meaning the
// conversion lost with a correct syntax reading. Group switch meaning (SOP_GOAL_MEANING=on/off); a single switch overrides
// it. All on by default: they keep what the text says, and stay on unless a judged dip shows a real new error.
//   identity   B2: a thing referred to more than once in a circuit keeps one wire (agent=$i1 theme=$i1 for "A dog bit
//              itself"), never two copies of its word; a thing referred to once may still be written as its word
//   goalor     B3: requests, questions or statements joined by "or" are one goal listing them in `either` (settled case
//              33), not two goals as with "and"
//   linkneg    B4: a negation on a linking word ("not to Alice") is polarity=negative on the thing of the link (settled
//              case 34), never dropped and never put on the action
//   quantneg   B5: "not" before a quantifier ("not every") keeps the quantifier with polarity=negative on the thing's wire
//              (settled case 35); the writer writes both of two different values of a one-value key and counts the
//              conflict (valueConflicts) instead of keeping the first
//   aspects    B9: the perfect progressive ("has been running") keeps aspect=perfect aspect=progressive (settled case 6)
//   measure    B8: a number with a fractional part is a measure (measure=2.5, settled case 36), not a describing word with
//              quantity=several; minimum and maximum take decimals
//   frames     B7: verb frames of lexicon/en.goal/verbs.sop: control=object ("told Mary to leave": Mary leaves; Mary is the
//              recipient, the infinitive the theme), control=subject ("promised"), predicative=object ("elected John
//              president": theme John, result president); a name or a living noun counts as a person for the recipient
//   dates      B12: a calendar date is one wire concept="date" with the said parts year, month, day (ISO 8601; settled case
//              38), with its relation kept; a date that does not exist is kept as written (a query wire with its name);
//              arithop never reads a date token as a subtraction
//   relgapfix  relgap defects (reference diagnosis 2026-12-11): the gap goes back to the thing only for a relative clause
//              (no linking word, or a relative or question word), never after "of", "to", "if", "like", ...; a bare past
//              participle ("baked in oil", "named Steven", "based on") takes the thing as theme, never as doer; the
//              thing of a copula's description keeps one wire (what pointed at it points at the copula's wire)
export const MEANING = ['identity', 'goalor', 'linkneg', 'quantneg', 'aspects', 'measure', 'frames', 'dates', 'relgapfix']
Object.assign(STACK_DEFAULTS, Object.fromEntries(MEANING.map(b => [b, true])))
// 2026-12-11 own lists (docs/results/2026-12-11-own-lists; form.md settled case 39; pieces.mjs ownContent):
//   ownlists   after a colon or a lead that points forward, the user's own instructions, rules and specification (most
//              items an imperative, a rule to the assistant or a question; no verb of processing in the lead) are read
//              item by item, list markers dropped; material to be processed (improve, translate, summarize, check, …;
//              quoted, fenced or code) and lists of noun phrases stay one attachment
// On by default after the measurement (2026-12-11, results page): gold segmentation recall 50.6 -> 53.9, precision 47.2
// -> 45.2 (F1 48.8 -> 49.2); paired 2026-12-08 draw, 13 rows change, goals accepted among the differing goals flexible
// 41 -> 143, normal 29 -> 91, perfect 18 -> 62 (judge-devin, rules ce7ef15a1c83); content words held 92.8 -> 93.3%;
// controls 14 of 14.
STACK_DEFAULTS.ownlists = true
export function stackOn(name) {
  const v = process.env['SOP_GOAL_' + name.toUpperCase()]
  if (v === 'on') return true
  if (v === 'off') return false
  // SOP_GOAL_BUGS=on/off: the switches of the 2026-12-09 bug batch together (a single switch overrides it)
  if (BUGS.includes(name) && process.env.SOP_GOAL_BUGS === 'on') return true
  if (BUGS.includes(name) && process.env.SOP_GOAL_BUGS === 'off') return false
  if (SEG.includes(name) && process.env.SOP_GOAL_GOALSEG === 'on') return true
  if (SEG.includes(name) && process.env.SOP_GOAL_GOALSEG === 'off') return false
  if (SEG.includes(name)) return STACK_DEFAULTS[name]
  if (SEG2.includes(name) && process.env.SOP_GOAL_GOALSEG2 === 'on') return true
  if (SEG2.includes(name) && process.env.SOP_GOAL_GOALSEG2 === 'off') return false
  if (SEG2.includes(name)) return STACK_DEFAULTS[name]
  if (HEADS.includes(name) && process.env.SOP_GOAL_HEADS === 'on') return true
  if (HEADS.includes(name) && process.env.SOP_GOAL_HEADS === 'off') return false
  if (HEADS.includes(name)) return STACK_DEFAULTS[name]
  if (TYPES.includes(name) && process.env.SOP_GOAL_TYPES === 'on') return true
  if (TYPES.includes(name) && process.env.SOP_GOAL_TYPES === 'off') return false
  if (TYPES.includes(name)) return STACK_DEFAULTS[name]
  if (LOST.includes(name) && process.env.SOP_GOAL_LOST === 'on') return true
  if (LOST.includes(name) && process.env.SOP_GOAL_LOST === 'off') return false
  if (LOST.includes(name)) return STACK_DEFAULTS[name]
  if (EXTFAIL.includes(name) && process.env.SOP_GOAL_EXTFAIL === 'on') return true
  if (EXTFAIL.includes(name) && process.env.SOP_GOAL_EXTFAIL === 'off') return false
  if (EXTFAIL.includes(name)) return STACK_DEFAULTS[name]
  if (EXTFAIL2.includes(name) && process.env.SOP_GOAL_EXTFAIL2 === 'on') return true
  if (EXTFAIL2.includes(name) && process.env.SOP_GOAL_EXTFAIL2 === 'off') return false
  if (EXTFAIL2.includes(name)) return STACK_DEFAULTS[name]
  if (EXTFAIL3.includes(name) && process.env.SOP_GOAL_EXTFAIL3 === 'on') return true
  if (EXTFAIL3.includes(name) && process.env.SOP_GOAL_EXTFAIL3 === 'off') return false
  if (EXTFAIL3.includes(name)) return STACK_DEFAULTS[name]
  if (MEANING.includes(name) && process.env.SOP_GOAL_MEANING === 'on') return true
  if (MEANING.includes(name) && process.env.SOP_GOAL_MEANING === 'off') return false
  if (MEANING.includes(name)) return STACK_DEFAULTS[name]
  if (ROLES_SW.includes(name) && process.env.SOP_GOAL_ROLES === 'on') return true
  if (ROLES_SW.includes(name) && process.env.SOP_GOAL_ROLES === 'off') return false
  if (ROLES_SW.includes(name)) return STACK_DEFAULTS[name] ?? false
  if (!BUGS.includes(name) && process.env.SOP_GOAL_STACK === 'on') return true
  if (!BUGS.includes(name) && process.env.SOP_GOAL_STACK === 'off') return false
  return STACK_DEFAULTS[name] ?? false
}
// 2026-12-11 heads of form and pass 1 (docs/results/2026-12-11-heads-and-pass1): goals produced under another head word
// than form.md gives, and clauses pass 1 folds into another. Single switches, off until measured:
//   causehave  the causative "have" of a request ("Have the story start with …"): the clause inside, with a subject of its
//              own, is the request (settled case 7; wrappers.sop row have_cause)
//   semimodal  periphrastic modals as wrappers, like "have to": "X needs to …" when X is not the user, "be required
//              to", "it is possible to" give the clause inside modality=necessity/possibility (wrappers.sop rows)
//   whatis     "What is a X?", "what are Xs", "what is X" with no definite word ("the", "my", "this") before X: a
//              query with no head word and the thing in `topic` (settled case 1); "What is the capital of Australia?"
//              stays the thing, found by its description
//   existbe    "there is/are X": concept="be" with X as theme (settled case 27), also for one thing (before: X itself,
//              or "be" only for several things)
//   coordsplit a clause with a subject of its own joined by "and"/"but" to a clause that is the argument of another
//              ("what bothers me is these accusations and i feel …"): a statement of its own, not a part of that argument
export const HEADFORM = ['causehave', 'semimodal', 'whatis', 'existbe', 'coordsplit']
// Defaults after the measurement (2026-12-11, docs/results/2026-12-11-heads-and-pass1): causehave, semimodal, whatis and
// existbe on (gold recall 50.6 -> 52.6 and precision 47.2 -> 49.1 together, ownlists off, each alone up in both; controls hold; dev
// changes read as right); coordsplit off (gold recall +1 goal but precision 47.2 -> 47.0: the split statements of long
// texts are mostly not gold goals).
Object.assign(STACK_DEFAULTS, {causehave: true, semimodal: true, whatis: true, existbe: true, coordsplit: false})
