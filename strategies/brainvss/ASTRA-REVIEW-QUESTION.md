You are reviewing failed experiments of a research project. Do not run commands; answer in prose. For each failed
experiment below, say whether the failure looks real or is more likely a mistake in how it was built, trained or
measured; what the most likely root cause is; what minimal experiment would tell the difference; and whether it is
worth retrying (and how). Be concrete and skeptical; rank by expected value.

Context: brainVSS is a vector-symbolic reader (book "Meaning as a Path": fixed random phase-vector word stars; learned
keys per word kind; a "route book" of drawings (from the opener, pair of kinds with the previous member, path-integrated
position, backward claim, beacon of empty keys), each with distance, voting with learned per-kind weights; cleanup
against named role stars with a margin; recursion by condensing a closed constellation into one star in its parent;
training by per-wire cos(S, S*) + key cross-entropy). The task: English assistant messages -> syntactic circuits (typed
wires clause/nominal/relation/coordination; every word on one key; wires hold wires; relations point between wires;
the circuit is a DAG sortable by levels; ~6% of labels have a non-contiguous wire). Data ~240k messages (mostly
templated webmeet messages + 65k general corpora). Measurement: a fresh 1% sample "f" (2,592 messages) held out from
brainVSS training; labels are judged circuits. Reference readers held out: rVSS (transition-based pilot, ~1.9M params,
VSA state) exact 67.1% webmeet / 72.3% general, GOAL (judge-accepted) 86.6% / 88.1%; spaCy GOAL 92.2% / 95.3%.

What worked: B0 (blocks of 8 terms read back long texts 99.5%), B1 (route book with grouping given: keys right 97.31%
vs 95.80% logistic control), B2 verifier (AUC 0.778; with a ModernBERT cross-encoder 0.856; 10-20x faster).

Failed experiments:
1. r0: grouping from rVSS (trained on the test texts) + keys from B1. Exact 72% vs rVSS 81% on those texts. Keys were
   chosen without the schema's per-wire constraints (162 missing required key, 123 repeated single-value key, 58
   fragment/verb mix-ups among invalids).
2. B3: at every rVSS pilot decision, B1 places the incoming word in each candidate receiver (open wire, wire below,
   a fresh wire of each type); vote margin, drawing agreement and best key log-prob are added to the pilot's score via
   learned weights; losses: move CE + key CE + per-wire cos on the gold grouping. A first run had a leak (+5.5 on long
   opens), after the fix: all decisions 0.9773 vs 0.9765 control, open at 8+ words +1.2 (seeds +1.4/-0.4/+2.5), close
   at 2-3 +0.07, coordination +3.1. Stop rule (+2 open 8+, +1 close 2-3) failed.
3. B3c: span critic. Each candidate group (contiguous span; a wire's words plus its child groups) compiled into a
   condensed star + a context star (rest of the message); MLP 1M params -> P(real). Negatives: rejected-circuit wires,
   one-word boundary shifts, merges, splits, random spans. AUC 0.972 (bag-of-words control 0.935). CKY chart over spans
   to pick the grouping: 29.8% exact grouping (rVSS-trained 84.4%); 76% critic errors (wrong grouping scored >= gold),
   whole-message span over-predicted. v2: structured hinge with loss-augmented decoding, K-best chart (K=4), judged
   labels weighted 3: 36.5% exact (search errors 4%). No type and no keys in the span star (keys need the wire type,
   unavailable at decode time); training labels are mostly older "agreement" labels with a convention differing from
   the judged test labels (one group over a whole multi-sentence message: 37% of agreement labels, 6% of judged test).
4. B3r: candidates = spaCy, rVSS, rVSS n-best (beam 10), one-edit variants. Oracle@2 96.7% (rVSS saw the texts),
   oracle@10 97.5%. Choosers: ModernBERT 29.5% exact, B2 14.7%, mean 31.3%; a reranker with readers' evidence 82.9%
   (spaCy 80.7%); B2 ranks accepted above a near miss in 75% of pairs but first among ~8 near misses in 16% of groups.
5. Beacon as a confidence signal in B2: AUC 0.778 -> 0.781.
6. E1 (the book's reader made recursive) — already reviewed separately; its advice is being applied.

Also review: the decision to measure only exact equality with the label (instead of judged acceptability) in several of
these experiments, and the use of mostly agreement labels for training.
