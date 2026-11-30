# brainVSS dist: word vectors learned from raw text (probe, 2026-11-30)

Question: do word vectors learned **without labels** from our own messages carry a word's role and the wire
boundaries better than the station model (the unsupervised HMM whose 25 stations feed brainVSS's kinds today)?
Everything here runs on CPU; nothing in the reader changes.

## Method

| Step | What |
| --- | --- |
| Text | the `text` column of all of `webmeet-dataset/syntactic/` (1,120,836 messages, 12.1M words); E1's dev split and the fresh f texts left out; never `nlu/` (`tokens.mjs`) |
| Vectors | position-aware co-occurrence (window 2, left and right kept apart), PPMI (positive pointwise mutual information) with context smoothing 0.75, truncated SVD (singular value decomposition) to 128 and 64 dimensions, words seen at least 3 times (`vectors.py`) |
| Probe data | 60,527 E1 training messages for fitting, the 2,443 dev messages for testing, gold keys and oracle moves per word (`probe_data.py`) |
| Probe | the same one-hidden-layer MLP (multi-layer perceptron, 256 units) for every feature set, 3 seeds (`probe.py`); tables by `tables.py` |

Feature sets for the word at p: **S** = stations of p-2..p+2 and the punctuation around the word (what brainVSS has
besides random word stars); **V** = the vectors of p-1, p, p+1; **I** = the word's identity (memorising the word);
**I3** = identities of p-1, p, p+1; **R** = a random vector per word (control: per-word features with no meaning);
**Vw** = the vector of p only; **Vt** = V with a letter-trigram back-off for words without a vector.

## Result (dev, 29,379 words, errors, mean of 3 seeds)

| Target | S | S+I | S+R | S+V (64) | S+V (128) | V alone (64) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| key of the word (9 keys) | 1,570 | 832 | 817 | **624** | 574 | 873 |
| first word of its wire | 1,005 | 767 | 742 | **640** | 602 | 901 |
| last word of its wire | 1,533 | 1,110 | 1,128 | **987** | 976 | 1,262 |
| a wire opens before the word | 997 | 763 | 731 | **638** | 600 | 909 |
| a wire closes before the word | 1,441 | 1,013 | - | **754** | 731 | - |

Reading:

1. The vectors carry most of what the stations lack: key errors fall by 60% (1,570 to 624) and close errors by
   48% (1,441 to 754) when the vectors of the word and its two neighbours are added.
2. They beat memorising the word (S+I 832) also on frequent words (50+ occurrences: 464 against 614), and a random
   vector per word (S+R 817) does as well as identity, so the gain comes from **similarity between words**, not from
   having a per-word feature.
3. The vectors alone (873) beat the stations alone (1,570): the station model is the weaker of the two sources.
4. The neighbours matter: the vector of the word alone (Vw) gives 839, the three vectors 624.
5. On words rare in the labelled set (fewer than 5 occurrences) the gain is smaller but real (keys 106 to 68).

Nearest neighbours (128 dimensions) look right: blue ~ red, yellow, orange; under ~ underneath, beneath, above;
tomorrow ~ today, tonight, Friday; delete ~ remove, erase, cancel; arrow ~ connector, node, box.

Caveat: a probe sees gold context and one word at a time; the reader decides with its own stack. The probe says
the information is there, not how much of it the reader will use.

## Size

64 dimensions in float16: 34,603 words take 4.4 MB; the vectors are learned in 31 seconds on CPU (100k words would take 12.8 MB), well inside the model budget.

## Next (coordinator)

Word stars made from these vectors in E1 (`--dist-stars`): a fixed random phase projection of the vector (a
fractional power encoding, Frady, Kleyko and Sommer), so similar words get similar stars, added to the kind window
beside the identity stars and the stations; paired against the same run without it.

## Commands

```sh
strategies/brainvss/dist/run.sh            # tokens, vectors, probe data, all probes (CPU, 4 processes), tables
strategies/brainvss/dist/run.sh probes     # the probes and tables only
```

Files (not in git): `.local-data/brainvss/dist/` (vectors `vec64.f16.npy`, `vec128.f16.npy`, `vocab.json`, tables `tables.md`).
