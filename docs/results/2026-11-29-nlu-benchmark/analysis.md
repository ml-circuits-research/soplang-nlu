# GOAL by nlu source and the two-reading rule

GOAL = messages whose circuit is at L8, L9 or L10, over all messages of the source (waiting circuits count as not accepted here).

| Source | Messages | rvss | spacy | brainvss-r0b |
| --- | ---: | ---: | ---: | ---: |
| all | 16000 | 71.5% (13 waiting) | 86.3% (10 waiting) | 63.4% (24 waiting) |
| banking77 | 1500 | 63.1% (7 waiting) | 88.4% (4 waiting) | 48.4% (9 waiting) |
| magicbrush | 1500 | 90.7% | 95.0% | 86.7% |
| massive | 4000 | 75.4% (2 waiting) | 87.8% (4 waiting) | 67.4% (2 waiting) |
| mtop | 2000 | 75.1% | 90.5% | 67.4% (1 waiting) |
| nvbench | 1000 | 33.1% (1 waiting) | 57.1% (1 waiting) | 25.2% (8 waiting) |
| presto | 3000 | 70.5% (1 waiting) | 83.9% (1 waiting) | 62.7% (1 waiting) |
| smcalflow | 2500 | 73.8% (2 waiting) | 90.3% | 66.8% (3 waiting) |
| taskmaster-1 | 500 | 64.2% | 77.6% | 53.4% |

## Two readings: spaCy and rVSS

One reading when spaCy and rVSS write the same core, both otherwise. Judged: a reading is acceptable at L8, L9 or L10.

| Source | Messages | Acceptable among readings | Single readings acceptable (messages) | Mean readings | Label among readings (exact) | On disagreement: spaCy acceptable / rVSS acceptable (messages) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| all | 16000 | 90.0% | 96.2% (8464) | 1.47 | 51.8% | 75.1% / 44.7% (7536) |
| banking77 | 1500 | 91.1% | 95.9% (760) | 1.49 | 65.9% | 80.7% / 30.8% (740) |
| magicbrush | 1500 | 96.7% | 97.9% (1094) | 1.27 | 56.5% | 87.2% / 72.2% (406) |
| massive | 4000 | 91.1% | 95.7% (2443) | 1.39 | 61.9% | 75.3% / 44.4% (1557) |
| mtop | 2000 | 93.1% | 97.6% (1155) | 1.42 | 53.2% | 80.7% / 45.2% (845) |
| nvbench | 1000 | 62.7% | 87.9% (132) | 1.87 | 15.0% | 52.5% / 25.7% (868) |
| presto | 3000 | 88.7% | 96.4% (1445) | 1.52 | 49.1% | 72.3% / 47.2% (1555) |
| smcalflow | 2500 | 94.4% | 96.2% (1201) | 1.52 | 42.8% | 84.9% / 54.3% (1299) |
| taskmaster-1 | 500 | 83.8% | 92.3% (234) | 1.53 | 44.8% | 64.7% / 40.6% (266) |

15 messages have a reading still waiting for a judge; it counts as not acceptable.
