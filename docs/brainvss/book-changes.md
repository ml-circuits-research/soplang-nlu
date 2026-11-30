[Home](../README.md) › [brainVSS](README.md) › Changes against the book

# brainVSS: what is changed against the book

This page: every place where brainVSS departs from the book ["Meaning as a Path"](https://scriptahub.com/books/meaning/as/a/path/bk-85adcf86fc264f11/en/full_content.html)
and its repository, with the evidence that justified the change, so the book can be revised. Kind: Reference.

The owner wrote the book; it aims at short texts and points a direction. On 2026-11-30 the owner pre-approved
improvements of its ideas when the data supports them and they stay in its spirit. Each change is listed here when
it lands, by the agent that made it.

## How to read a row

| Column | Meaning |
| --- | --- |
| Book | what the book (or its repository) does |
| brainVSS now | what brainVSS does instead |
| Why | the measured failure that motivated it, with exact counts |
| Evidence | the experiment and its result (paired, held-out), with the record's path |
| Status | proposed / landed / reverted |

## Changes

| Part | Book | brainVSS now | Why | Evidence | Status |
| --- | --- | --- | --- | --- | --- |
| (rows are added as changes land) | | | | | |
| Reading (E1's decoder) | the reader's few choices made at closing and gathering are single decisions: the close atoms (clause form, relation ambiguity), the conjuncts a coordination gathers and the keys of claimed held-aside stars | with `decode.py --branch-atoms` (E7b; off by default), these also branch like a word's key: the second clause form or the other ambiguity mark, and the second option of the most uncertain gather or claim decision, each when it is within the branching limit (4 nats) | on 400 dev messages, the accepted history left e7a's beam because the decoder never proposed the move in 134 (33.5%): the ambiguity atom 52, a coordination's gathers 19, a claim 12, a clause form 6 | full dev (1,288 messages, e7a): the forced accepted history is in the beam for 49.8% vs 42.2% (113 rescued, 16 lost); decoding time about 1.65×; `strategies/brainvss/e7b/README.md` | landed (option) |
| The state a gate or a key is trained on (E1's training records) | the book trains and reads one chart per sentence from the same walk; it has no wire that waits inside another one. E1, made recursive, described a wire in training by the label's final tree (the longest prefix of its final rows already members) and in reading by the live state | with `prep.py --live` (records v4; off by default) every record describes the wire asked, its holder and the wire below by their members as they stand at the decision, through `context.py` `live_members`, the function `decode.py` reads with: a conjunct waiting in its holder (at the key its coordination will take) is shown, with that key filled | a coordination that opens inside a clause or relation was read right at 3 of 111 words (rVSS 120 of 148) and in 1 of 153 messages (rVSS 73); on the same model and the same 153 "stay" decisions before such a coordination the gate is right 149 times with the training record and 11 times with the reader's own context; under teacher forcing those moves looked right 91-95% of the time (a leak: the missing conjunct told the answer) | `rootcause/context_check.py`: decisions whose members differ between record and reader 479 of 16,374 on v3, 0 on v4 (largest score difference 0.084); run `e1l-s1` (e1c + one epoch on v4) against the control `e1c-cont-s1`: fresh f, greedy: coordination words inside a wire read right 90 of 120 against 4 of 118, class B messages 50 against 1 of 153, grouping 1,673 against 1,592 of 2,581 (+3.1 points), exact circuits 55.8% against 53.2%; coordination at the message level 174 of 189 against 169 of 175; `strategies/brainvss/e1/ROOT-CAUSE.md` sections 4, 7, 9; `.local-data/brainvss/rootcause/context-check-e1c*.json` | landed (option `prep.py --live`; records v4 and run `e1l-s1` are the new base) |
| The end of the message (E1's walk) | the book ends the reading at the end of the sentence; E1's walk closes every wire after the last word and ends the message as soon as nothing is held aside, so no wire can open over the closed top wires | with `decode.py --end-open` (off by default) the open gate is asked at the message level after the last word even when nothing is held aside (end, or a coordination over the closed top wires), as the training records already do | 67 of the 2,581 fresh-f labels open a wire after the last word where the walk has ended the message (60 a coordination of top wires with no conjunction); E1c groups 0 of them right (rVSS 5) | measured on `e1c-s1`, fresh f, greedy: 0 of 2,592 readings change; the gate never chooses the coordination because at the message level it sees no members (the message level has no rows). Needed next: the message level described like a wire. `.local-data/brainvss/rootcause/decode/e1c-s1-fresh-f-b1eo-*`, `rootcause/support.py` | landed (option), no gain yet |
| The gates' evidence (E1's close and open gates) | the book's gate is one number per word category; DESIGN made it a gate on the pair (opener, incoming star), E1's two pair memories G1, G2 (256-slot lookups over bound pair codes) | proposed, behind `train.py --starread P` (off by default): beside G1/G2 the gates also read wire stars as bundles, linearly, as rVSS reads its view: the open wire's kind-track star so far (Σ R_key ⊗ Zs(p_s − p_member) ⊗ kind, / √n) bound with its type, alone and with the incoming word's kind; the holder's star; the last closed wire's condensed star; scored against P prototype stars per gate output, part weights starting at 0 | 724 of 829 close errors fall where a G1/G2 lookup is diffuse; bound codes are near-orthogonal, so each combination is learned alone, while a star is a sum and similar wires share terms | screen at equal budget (470 steps from e1l-k3, v4): dev table close errors 852 vs 835, open 496 vs 517, key 478 vs 458, messages with every move right 1,157 vs 1,160; dev500 grouping 17 fixed / 14 broken (p = 0.72). Not a test: the part weights stayed at about 0.01 (with u = 0 the prototypes get no gradient). `strategies/brainvss/e1/E1S.md` | proposed; to be screened again on E1v2 with a zero-start linear readout |

## Root-cause findings that drive the changes (2026-11-30)

Sources: `strategies/brainvss/e1/ROOT-CAUSE.md` (Fable agent), `ASTRA-ROOT-CAUSE.md`, `SOL-ROOT-CAUSE.md`,
`OPUS-ROOT-CAUSE.md`, `strategies/brainvss/e7b/README.md`.

| Finding | Counts (fresh f, 2,581 messages) |
| --- | --- |
| The gap to rVSS is grouping: when wires open and close | whole skeleton right E1c 1,550 vs rVSS 1,898 (gap 348); first divergence a wrong number of closes 672 vs 407 |
| Gates were trained on a state the reader never sees (members from the label's final tree, not the live state) | coordination inside a clause or relation: 1 of 153 messages vs rVSS 73; same decision right 100% with the training context, 0% with the reader's (first 60 messages) |
| Moves the walk cannot make | reopen/point needed by 111 labels (rVSS reads 35); an open at the end of the message forbidden by the walk: 67 labels |
| Gate evidence comes from two 256-slot pair memories read by near-hard attention; the errors sit where the attention is diffuse, but this is not a capacity limit (Opus) | close error 5.4% when the memory attention is least sharp vs 0.3% when sharpest; 724 of 829 close errors where at least one memory is diffuse. With 1,024 slots, one epoch from e1c: 736 close errors vs 742 for the matched control (dev 837 vs 851); a linear readout of the same codes: 829 → 829 |
| More training is the measured lever (Opus) | one more epoch from e1c (`e1c-cont-s1`): close errors 829 → 742 and open errors 444 → 393 (teacher forcing); greedy exact 52.08% → 53.2%, grouping 60.79% → 62.15% on fresh f (dev 42.45% → 44.29%, 51.74% → 53.01%) |
| The close gate's missing information is not in the word kinds (Opus) | gold keys of the incoming word, opener and previous member, with their conjunctions, remove at most 44 of 824 close errors (residual probe); kinds give 94% of gold keys by a linear probe |
| An earlier wrong word key can bar a needed close | 78-80 nominals without a head whose close the declared constraint forbids. Relaxing the constraint at decoding (`decode.py --relax-head`) changes 0 of 2,443 dev decodes: the gate's beacon state ("head still empty") learned the same rule (Opus) |
| Training labels disagree on boundaries only a little, except whole multi-sentence messages (Opus) | minority boundary outcome within a 4-word pattern: judge 2.41%, spaCy 3.13%; one top wire over a multi-sentence message: 22% of judged, 5.5% of spaCy labels |
| With every gate decision right, brainVSS would group better than rVSS | oracle on all gates: grouping 86.4% vs base 60.5% (rVSS 73.5%), on 655 messages |

Up: [brainVSS](README.md)
