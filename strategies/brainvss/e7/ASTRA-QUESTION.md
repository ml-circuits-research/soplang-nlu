You advise on HOW to build a fixed, owner-chosen experiment; do not propose a different direction. Do not run commands; answer in prose, concrete and testable, ranked by expected value per effort.

Context: brainVSS is a vector-symbolic reader (fixed random phase-vector word stars, learned keys per word kind, a route book of drawings that vote, cleanup, recursion by condensing a closed constellation into one star in its parent). Its discrete reader (E1/E1c, gates + held-aside + beacons) reaches 53% exact circuits vs 67% for a held-out transition-based baseline; its guided verifier B2 flags bad circuits (AUC 0.78) but chooses poorly among near misses (15%) because it scores each candidate under that candidate's own grouping.

The owner's direction (fixed):
## E7: the text's star by soft reading (owner's direction, 2026-11-29; the priority)

Goal: brainVSS gives a text a star with meaning, built from the text alone, without first having to write a correct
circuit. The book's training target is cos(S, S*): the star built from the text must land near the star of the correct
circuit; the reader does not have to commit to one grouping. E7: (1) soft reading: at each word the route book places it
in every open constellation, weighted by the probability of that choice (and opens/closes as soft weights), so the text's
star is a weighted superposition; (2) trained on the star: near S* of the accepted circuit(s) of the message, far (by a
margin) from S* of near misses (judged rejections, corrections' originals, one-edit variants); (3) measured as a chooser
(rank spaCy, rVSS and their variants by distance to the text's star; pick the closest) against ModernBERT and B2, and
as a verifier (distance as a score, AUC), on held-out texts; later as an embedding for long texts. Astra advises on the
how; the direction does not change without the owner.

Questions: 1) How to make soft reading over a recursive stack tractable and differentiable (weighting placements and opens/closes, condensing superposed constellations) without the superposition blurring the star so much that near misses become indistinguishable (capacity ~dozens of terms per 1024 dims)? 2) Which contrastive loss and negative mining (judged rejections, corrections' originals, one-edit variants) will best separate the correct circuit's star from near misses, and how to keep gate supervision from fighting it? 3) Pitfalls in measuring it as a chooser and verifier (leakage, candidate pools, calibration of the margin for 1-3 readings)?
