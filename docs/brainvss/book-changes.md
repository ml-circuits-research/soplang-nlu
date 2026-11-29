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

## Root-cause findings that drive the changes (2026-11-30)

Sources: `strategies/brainvss/e1/ROOT-CAUSE.md` (Fable agent), `ASTRA-ROOT-CAUSE.md`, `SOL-ROOT-CAUSE.md`,
`OPUS-ROOT-CAUSE.md`, `strategies/brainvss/e7b/README.md`.

| Finding | Counts (fresh f, 2,581 messages) |
| --- | --- |
| The gap to rVSS is grouping: when wires open and close | whole skeleton right E1c 1,550 vs rVSS 1,898 (gap 348); first divergence a wrong number of closes 672 vs 407 |
| Gates were trained on a state the reader never sees (members from the label's final tree, not the live state) | coordination inside a clause or relation: 1 of 153 messages vs rVSS 73; same decision right 100% with the training context, 0% with the reader's (first 60 messages) |
| Moves the walk cannot make | reopen/point needed by 111 labels (rVSS reads 35); an open at the end of the message forbidden by the walk: 67 labels |
| Gate evidence comes from two 256-slot pair memories read by near-hard attention; unseen combinations blur | close error 5.4% when the memory attention is least sharp vs 0.3% when sharpest; 580 of 829 close errors in the two least sharp fifths |
| An earlier wrong word key can bar a needed close | 78-80 nominals without a head whose close the declared constraint forbids |
| With every gate decision right, brainVSS would group better than rVSS | oracle on all gates: grouping 86.4% vs base 60.5% (rVSS 73.5%), on 655 messages |

Up: [brainVSS](README.md)
