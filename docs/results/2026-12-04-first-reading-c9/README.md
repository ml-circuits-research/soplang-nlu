# First-reading ranker for brainVSS c9

The installed brainVSS checkpoint `v11-ka-c9-slim` had no first-reading ranker, so its default single reading was the
greedy one. This run fits the ranker for c9 by the recipe of the c7 run
([method and features](../2026-12-03-first-reading/README.md)): five weights that pick one reading among the greedy
reading and the beam candidates.

## Result on the locked development messages

Exact match of the first reading with the development label.

| Policy | Fit half (1,221) | Held-out half (1,222) | All (2,443) |
| --- | ---: | ---: | ---: |
| Greedy first | 829 | 828 (67.8%) | 1,657 (67.8%) |
| Ranker, as installed | 840 | 844 (69.1%) | 1,673 (68.5%) |
| Ranker with rVSS agreement | 840 | 821 (67.2%) | 1,673 (68.5%) |
| Best candidate in the beam (upper limit) | 1,015 | 1,013 (82.9%) | 2,028 (83.0%) |

On the held-out half the ranker fixes 21 first readings and breaks 5. Adding agreement with rVSS fixes 24 and breaks
31, so it is not installed. The held-out column uses weights fitted on the other half; the installed weights are
refitted on all 2,443 messages ([counts and weights](dev.json)).

No official measurement was made with these weights yet: the next read of official benchmark v2 with c9 measures them.

## Reproduce

`sh $SOP_NLU_LOCAL_DATA/brainvss/first-reading-c9/run.sh` decodes the development messages with c9 on six CPU shards
(`FIRST_READING_MODEL` selects the checkpoint in `../2026-12-03-first-reading/decode-dev.mjs`), computes the features
and fits. The weights of `dev.json` → `brain.weights` are copied to `first-reading.json` beside the checkpoint.
