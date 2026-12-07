# Official benchmark v2 · seed 2

All distinct circuits have a verdict or a frozen label match.

Each reader received a whole input and returned its default single reading. The second percentage measures acceptance with up to three readings. A linked span contributes its verdict to each row it covers. Missing readings count in the denominator. The NLU + REAL total counts each sampled turn once. The all-parts total also counts the concat and long reading tasks.

Agreement uses the most distinct readers supporting a circuit across their published candidates. Ties follow rank order, then brainVSS, rVSS and spaCy. Without agreement, the selected brainVSS reading wins, followed by the first available peer.

See sampling and attribution (`$SOP_NLU_RUNS/2026-12-04-official-2/real/README.md`) and [the benchmark protocol](../../validation/official-benchmark.md).

## Readers

Each cell gives single-reading GOAL / up-to-three GOAL.

| Part or source | Rows | brainvss | rvss | spacy |
| --- | ---: | ---: | ---: | ---: |
| NLU + REAL | 3200 | 59.72% / 64.66% | 58.16% / 58.16% | 69.28% / 69.28% |
| sample | 1600 | 89.44% / 92.63% | 86.50% / 86.50% | 89.25% / 89.25% |
| real | 1600 | 30.00% / 36.69% | 29.81% / 29.81% | 49.31% / 49.31% |
| concat | 160 | 68.13% / 71.25% | 41.25% / 41.25% | 91.25% / 91.25% |
| long | 263 | 1.52% / 1.52% | 1.90% / 1.90% | 33.84% / 33.84% |
| all scored parts | 3623 | 55.87% / 60.36% | 53.33% / 53.33% | 67.68% / 67.68% |
| longSeparate | 263 | 24.71% / 29.66% | 25.86% / 25.86% | 46.01% / 46.01% |
| NLU / banking77 | 150 | 84.67% / 87.33% | 81.33% / 81.33% | 91.33% / 91.33% |
| NLU / magicbrush | 144 | 95.14% / 96.53% | 97.22% / 97.22% | 94.44% / 94.44% |
| NLU / massive | 391 | 88.24% / 91.56% | 85.93% / 85.93% | 91.05% / 91.05% |
| NLU / mtop | 215 | 91.63% / 93.95% | 88.84% / 88.84% | 92.09% / 92.09% |
| NLU / nvbench | 111 | 81.98% / 86.49% | 51.35% / 51.35% | 69.37% / 69.37% |
| NLU / presto | 302 | 90.07% / 93.05% | 91.39% / 91.39% | 86.42% / 86.42% |
| NLU / smcalflow | 244 | 91.80% / 95.90% | 92.62% / 92.62% | 93.03% / 93.03% |
| NLU / taskmaster-1 | 43 | 88.37% / 95.35% | 83.72% / 83.72% | 83.72% / 83.72% |
| REAL / arc | 100 | 3.00% / 4.00% | 4.00% / 4.00% | 19.00% / 19.00% |
| REAL / fixtures | 6 | 66.67% / 83.33% | 66.67% / 66.67% | 83.33% / 83.33% |
| REAL / gsm8k | 200 | 23.50% / 39.00% | 21.50% / 21.50% | 62.50% / 62.50% |
| REAL / ifeval | 220 | 36.36% / 43.64% | 37.27% / 37.27% | 49.55% / 49.55% |
| REAL / ifeval-transfer | 321 | 24.61% / 28.97% | 19.31% / 19.31% | 36.76% / 36.76% |
| REAL / mtbench | 160 | 41.25% / 46.25% | 41.25% / 41.25% | 68.75% / 68.75% |
| REAL / oasst2 | 193 | 57.51% / 65.28% | 56.99% / 56.99% | 74.61% / 74.61% |
| REAL / wildchat | 400 | 22.50% / 27.75% | 26.50% / 26.50% | 39.75% / 39.75% |
| long / ami | 106 | 0.94% / 0.94% | 0.94% / 0.94% | 35.85% / 35.85% |
| long / docci | 12 | 8.33% / 8.33% | 16.67% / 16.67% | 50.00% / 50.00% |
| long / dolly-15k | 22 | 4.55% / 4.55% | 4.55% / 4.55% | 27.27% / 27.27% |
| long / gutenberg | 53 | 0.00% / 0.00% | 0.00% / 0.00% | 20.75% / 20.75% |
| long / oasst2 | 10 | 10.00% / 10.00% | 10.00% / 10.00% | 10.00% / 10.00% |
| long / simple-wikipedia | 19 | 0.00% / 0.00% | 0.00% / 0.00% | 52.63% / 52.63% |
| long / wikibooks | 6 | 0.00% / 0.00% | 0.00% / 0.00% | 16.67% / 16.67% |
| long / wikinews | 10 | 0.00% / 0.00% | 0.00% / 0.00% | 10.00% / 10.00% |
| long / wikipedia | 25 | 0.00% / 0.00% | 0.00% / 0.00% | 60.00% / 60.00% |

## Combinations

Each cell gives single-reading GOAL / up-to-three GOAL.

| Part or source | Rows | rvss+brainvss | spacy+brainvss | spacy+rvss+brainvss |
| --- | ---: | ---: | ---: | ---: |
| NLU + REAL | 3200 | 60.47% / 68.41% | 60.66% / 76.97% | 62.78% / 77.69% |
| sample | 1600 | 89.94% / 95.56% | 90.13% / 97.25% | 91.63% / 97.69% |
| real | 1600 | 31.00% / 41.25% | 31.19% / 56.69% | 33.94% / 57.69% |
| concat | 160 | 78.13% / 86.25% | 79.38% / 96.88% | 83.75% / 98.13% |
| long | 263 | 1.52% / 3.04% | 27.76% / 34.60% | 28.52% / 34.60% |
| all scored parts | 3623 | 56.97% / 64.45% | 59.09% / 74.77% | 61.22% / 75.46% |
| longSeparate | 263 | 27.38% / 34.60% | 27.76% / 50.95% | 30.04% / 52.09% |
| NLU / banking77 | 150 | 84.00% / 92.67% | 86.00% / 97.33% | 88.00% / 98.67% |
| NLU / magicbrush | 144 | 96.53% / 98.61% | 95.83% / 99.31% | 97.22% / 100.00% |
| NLU / massive | 391 | 88.75% / 94.63% | 89.51% / 96.93% | 90.03% / 97.19% |
| NLU / mtop | 215 | 91.63% / 95.81% | 92.56% / 97.21% | 93.02% / 97.67% |
| NLU / nvbench | 111 | 82.88% / 89.19% | 81.98% / 91.89% | 81.98% / 92.79% |
| NLU / presto | 302 | 90.40% / 97.02% | 90.73% / 97.02% | 93.71% / 97.35% |
| NLU / smcalflow | 244 | 92.62% / 97.54% | 91.39% / 100.00% | 93.44% / 99.59% |
| NLU / taskmaster-1 | 43 | 90.70% / 97.67% | 88.37% / 93.02% | 93.02% / 95.35% |
| REAL / arc | 100 | 3.00% / 5.00% | 3.00% / 22.00% | 3.00% / 24.00% |
| REAL / fixtures | 6 | 66.67% / 83.33% | 66.67% / 100.00% | 66.67% / 100.00% |
| REAL / gsm8k | 200 | 25.50% / 40.00% | 26.50% / 71.00% | 32.00% / 69.00% |
| REAL / ifeval | 220 | 37.73% / 48.64% | 37.73% / 60.91% | 40.91% / 61.82% |
| REAL / ifeval-transfer | 321 | 24.61% / 33.64% | 24.61% / 45.48% | 24.92% / 48.60% |
| REAL / mtbench | 160 | 43.13% / 52.50% | 42.50% / 75.00% | 46.88% / 75.00% |
| REAL / oasst2 | 193 | 58.03% / 74.09% | 58.55% / 82.90% | 64.25% / 83.94% |
| REAL / wildchat | 400 | 23.75% / 32.00% | 24.00% / 44.25% | 25.75% / 45.25% |
| long / ami | 106 | 0.94% / 0.94% | 33.02% / 35.85% | 33.02% / 35.85% |
| long / docci | 12 | 8.33% / 25.00% | 8.33% / 50.00% | 8.33% / 50.00% |
| long / dolly-15k | 22 | 4.55% / 9.09% | 4.55% / 31.82% | 9.09% / 31.82% |
| long / gutenberg | 53 | 0.00% / 0.00% | 18.87% / 20.75% | 18.87% / 20.75% |
| long / oasst2 | 10 | 10.00% / 20.00% | 10.00% / 20.00% | 20.00% / 20.00% |
| long / simple-wikipedia | 19 | 0.00% / 0.00% | 52.63% / 52.63% | 52.63% / 52.63% |
| long / wikibooks | 6 | 0.00% / 0.00% | 0.00% / 16.67% | 0.00% / 16.67% |
| long / wikinews | 10 | 0.00% / 0.00% | 0.00% / 10.00% | 0.00% / 10.00% |
| long / wikipedia | 25 | 0.00% / 0.00% | 60.00% / 60.00% | 60.00% / 60.00% |

## Whole long cases

A case passes when every constituent row passes. Each cell gives single-reading / up-to-three accepted cases.

| Reader | Paragraphs (95) | Documents (5) |
| --- | ---: | ---: |
| brainvss | 4 / 4 | 0 / 0 |
| rvss | 5 / 5 | 0 / 0 |
| spacy | 20 / 20 | 0 / 0 |
| rvss+brainvss | 4 / 8 | 0 / 0 |
| spacy+brainvss | 4 / 22 | 0 / 0 |
| spacy+rvss+brainvss | 6 / 22 | 0 / 0 |

[Machine-readable counts and verdict provenance](results.json)
