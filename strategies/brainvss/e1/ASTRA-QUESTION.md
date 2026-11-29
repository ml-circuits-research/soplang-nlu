You are an expert in vector-symbolic architectures (VSA/HRR/FHRR), parsing (transition-based and span-based), and
calibrated uncertainty. Do not run commands; answer in prose with concrete, testable proposals, ranked by expected gain
per effort.

## Task
English user messages (assistant commands: calendar, documents, diagrams, drawing, plus general corpora) are formalized
into "syntactic circuits": a set of typed wires (clause, nominal, relation, coordination), each word on exactly one key
of one wire (verb, auxiliary, subject, complement, modifier, head, dependent, marker, conjunction, discourse...), wires
holding other wires (nesting), relations pointing from one wire to another (attachment), coordination of conjuncts,
occasional ellipsis/pointers. The circuit is a DAG, topologically sortable by levels (holding forms a tree; relations and
pointers add cross edges; about 6% of labels have a non-contiguous wire). A reader may return 1-3 circuits; success =
the judged-acceptable circuit is among them; confidently wrong single readings must be rare (target ≤ 2%).

## Readers and honest results (fresh 1% sample "f", 2,592 messages; texts held out from training unless noted)
- spaCy (pretrained transformer parser + hand-written writer rules): exact = label 78.1% webmeet / 87.6% general; judged
  acceptable (GOAL) 92.2% / 95.3%.
- rVSS (small model ~1.9M parameters: transition-based pilot over moves open/place/close/claim/gather/reopen/point; state
  = symbolic atoms + VSA stars of open/closed constellations; word kinds from letters/neighbours + station-HMM posteriors;
  beam 4). Held out: exact 67.1% / 72.3%, GOAL 86.6% / 88.1%. (Trained on the texts: exact 81%, GOAL 92% — memorisation.)
  Teacher-forced decisions held out: all 0.980, close 0.975, close at 2-3 words 0.956, open 0.971, open at 8+ words 0.889,
  coordination 0.924.
- Two readings (spaCy + held-out rVSS; one reading when they agree): label among readings 86.8% / 92.3%, single readings
  wrong 5.5% / 4.4%, mean readings 1.38 / 1.29.

## brainVSS (the book "Meaning as a Path": word stars = fixed random phase vectors; keys learned per word kind; a "route
book" of drawings proposes a word's address and they vote; cleanup against named role stars with a margin; recursion by
condensing a closed constellation into one star placed in its parent; trained by per-wire cos(S, S*) + key CE)
- B1 route book with the grouping given (five drawings: from the opener, pair of kinds with the previous member,
  path-integrated position, backward claim, beacon of empty keys; each with distance; vote with learned per-kind weights;
  cleanup): keys right 97.31% vs 95.80% for a logistic control; 75% of messages with all keys right vs 57%.
- B2 verifier (features from replaying a candidate's grouping through the route book: min key log-prob, disagreement,
  per-wire cos, residual; logistic): AUC 0.778 for spotting bad circuits (ModernBERT cross-encoder 0.829; mean 0.856);
  9-17 ms/circuit on CPU. As a chooser among ~10 near-miss candidates it fails (15% exact; ModernBERT 30%); between the
  spaCy and rVSS circuits only, mean of both verifiers is right 84.6% (spaCy 80.7%, rVSS-trained 81.3%).
- B3 (our addition: route-book vote scores added to the rVSS pilot's receiver choice): +0.08 overall, +3.1 on
  coordination, stop rule failed.
- B3c (span critic over condensed group stars + context star, CKY chart, structured hinge, K-best chart): 36.5% exact
  grouping (rVSS-trained 84.4%); 76% of v1 errors were critic errors (wrong grouping scored ≥ gold); spans lacked type and
  keys.
- E1, the book's reader made recursive (2.5M learned parameters): walk left to right; a close gate tests the top
  constellation; a closing constellation is placed in the one below (route book over holder keys + R_aside) or held
  aside; an open gate (one number per word kind + key-value memories over (opener, incoming) and (previous member,
  incoming) with distance + the beacon state of empty keys) picks nothing/nominal/relation/clause/coordination; a new
  constellation claims held-aside stars; the word is placed by B1. Trained teacher-forced: key CE + per-wire 1 - cos with
  soft receivers + gate losses + close atoms. Results held out: valid 98.9%; exact 47.7% / 52.7% (rVSS 67.1 / 72.3);
  grouping exact 55.1% / 62.9%; teacher-forced decisions all 0.957 (rVSS 0.980), close at 2-3 words 0.922 (0.956), open
  at 8+ 0.838 (0.889), coordination 0.815 (0.924). Gates alone: close 97.2%, open 98.8%. Without gate losses the cosine
  does not penalise wrong opens (open gate right on 69% of non-opening words). First wrong decision on dev: close gate
  shuts a nominal before a relation that should attach to it (321), stays open where it should close (191), relation
  ambiguity (185), word keys (270). The gate sees only the tested constellation (opener, last member, empty keys) and the
  incoming word, not the holder/stack; rVSS's view includes parent and stack. Not exposure bias (TF 42.0% all-correct vs
  free 40.9% exact on dev). Reopen/point not built (4.4% of labels). 1-3 readings from E1's own beam margins: at delta 0.5
  label among readings 51-57% with 39% of single readings wrong; ≤ 2% single-wrong unreachable (delta 4: 8.2% with 2.7
  readings).

## Constraints from the owner
No hand-written word lists naming nouns/adjectives (function words only); punctuation is evidence, never a rule; brainVSS
should stay faithful to the book's mechanisms (stars, keys, drawings, vote, cleanup, gates, held-aside, beacons,
condensing), but may be extended where the book is silent; small and fast (CPU decoding); the owner trusts brainVSS
conceptually more than rVSS and wants it to become a reader; train on the dataset (~240k messages, mostly webmeet
templates + 65k general), measure on held-out fresh samples.

## Questions
1. What are the 3-5 most promising changes to make E1's grouping (attachment/close decisions, coordination) competitive
   with rVSS while staying in the VSA/book spirit? Be concrete (what the gate sees, how it is encoded as stars, losses).
2. How should brainVSS produce 1-3 readings with well-calibrated confidence (≤ 2% confidently wrong singles), given that
   raw beam margins are poorly calibrated? (e.g. which features, calibration method, use of B2/ModernBERT, agreement with
   spaCy/rVSS.)
3. Is there a better way to use VSA algebra to score "jumps between levels" (attach to which open constellation at what
   depth) in one step, and to train it so wrong opens/closes are penalised?
4. Anything in our measurement or training setup that looks wrong or wasteful?
