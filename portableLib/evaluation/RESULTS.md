# Held-out parity and wall time

The [seeded benchmark](README.md) uses the held-out WebMeet dataset at
`6ac7f6fdffff3da40c217e4377e34a77de55a888` and the portable reader build
from research revision `04366fde2bbc22f5052ed6d5261addd717236817`. It
uses Node v22.23.2 and Python 3.12.3 on Linux ARM64 with Cortex-X925 and
Cortex-A725 cores. The native syntax readers run on the CPU with one
thread. Several independent runs occupied separate core sets towards
the end. The initial timing runs used the native goal head's default of
two threads. The runner now sets the native head to one thread.

## rVSS

Ordered syntax candidates, rejected circuits and errors matched exactly on
all 128 syntax cases, including all 56 cases above 40 words. Native and
portable each produced a validated first candidate on 125 of 128. Goal
circuits, errors and all syntax pieces given to the goal layer matched
exactly on 140 of 140 turns, including all 12 with preceding context.
Both goal pipelines returned goals on all 140, with identical unread
parts on six inputs.

| Words | Population | Cases | Whole syntax accepted on each side | Syntax median ms native / portable | Goal median ms native / portable |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1–12 | 13,799 | 24 | 24 | 43 / 128 | 48 / 149 |
| 13–25 | 1,839 | 24 | 24 | 108 / 312 | 121 / 361 |
| 26–40 | 413 | 24 | 24 | 238 / 612 | 254 / 741 |
| 41–80 | 128 | 24 | 24 | 379 / 1,006 | 386 / 1,150 |
| 81–160 | 63 | 24 | 22 | 858 / 2,219 | 856 / 2,389 |
| 161–292 sampled | 21 | 8 | 7 | 1,846 / 5,043 | 1,718 / 5,596 |
| Contextual | 566 | 12 | — | — | 181 / 555 |

The median paired portable/native multiplier was 2.77 for syntax and
2.94 for the complete goal pipeline. The syntax p95 was 1,891 ms native
and 4,816 ms portable. A separate V8 profile on three long inputs sampled
39% of ticks in action-prototype comparisons, 13% in vector bundling,
and 8% in the segmenter's linear layer. All profiling used the existing
implementation.

The 159-word Gutenberg row `syntax/eval/nlu/long-texts/gutenberg/0001.csv#22`
has a repeated subject in the reconstructed circuit. Row `#23` from
the same file has a coordination with mixed conjunct types. Both readers
reject these circuits. The 80-word Simple Wikipedia row
`syntax/eval/nlu/long-texts/simple-wikipedia/0001.csv#19` produces a
whole-text syntax candidate but reaches “no legal move” on a piece
cut by the semantic-goal layer in both runtimes.

## brainVSS wide beam

The eight-minute beam-8 run checkpoint included 66 syntax turns and nine
contextual turns. Native and portable returned the same ordered syntax
circuits and semantic goals on all of them, with no unread pieces. This
partial sample covers 24, 24, 12, 4 and 2 syntax turns in the first five
length strata respectively, with a longest turn of 97 words. The overall
median paired portable/native multiplier was 1.18 for syntax and 1.24
for the goal pipeline. The primary beam-8 run was pinned to CPUs 15–19.

| Words | Completed | Syntax median ms native / portable | Goal median ms native / portable |
| --- | ---: | ---: | ---: |
| 1–12 | 24 | 201 / 243 | 223 / 282 |
| 13–25 | 24 | 960 / 1,152 | 977 / 1,192 |
| 26–40 | 12 | 1,924 / 2,342 | 1,948 / 2,471 |
| 41–80 | 4 | 3,726 / 4,381 | 3,754 / 4,606 |
| 81–160 | 2 | 9,270 / 10,648 | 9,658 / 11,068 |
| Contextual | 9 | — | 955 / 1,213 |

An independent 97-word Wikipedia replay on CPUs 10–14 also matched all
three syntax candidates and all seven goals. That replay took 33.9 s
native and 26.9 s portable for syntax. The additional five-row long-only
schedule, which included a 268-word turn, reached its four-minute timeout
before writing a checkpoint. The measured beam-8 coverage ends at 97
words.

## rVSS SIMD follow-up

The SIMD build at `df6274f` matched native and the earlier portable
implementation on all 128 syntax turns, including the same three
validator rejections. Both portable runs loaded byte-identical rVSS
weights. Paired syntax-only reruns used CPUs 15–16 for baseline and
17–19 for SIMD. The median per-row native timing ratio between the
reruns was 1.006. The portable implementation was 1.82× faster by
the median of per-row speedups and took 1.54× native time by the median
of paired optimized/native ratios.

| Words | Earlier portable median ms | SIMD portable median ms | Median per-row speedup |
| --- | ---: | ---: | ---: |
| 1–12 | 137 | 85 | 1.74× |
| 13–25 | 323 | 169 | 1.81× |
| 26–40 | 667 | 352 | 1.88× |
| 41–80 | 1,061 | 612 | 1.89× |
| 81–160 | 2,230 | 1,167 | 1.83× |
| 161+ | 5,067 | 2,838 | 1.70× |
| All 128 | 687 | 374 | 1.82× |

The portable bundle SHA-256 values were
`3be61b6cc5622b68dfd5d924b01fd540f6534581fadb3500fe1c262a2d16899c`
for the first build and
`1cfda67a6b15c6e3eb860c88eb3821084034d7f80a4385abbb78783dd5c67994`
for the isolated SIMD replay.

## brainVSS greedy

Greedy brainVSS covered the same 128 syntax turns and 12 contextual turns
as rVSS. Every ordered syntax candidate and every semantic-goal circuit
matched. Each side accepted 120 of 128 whole syntax turns. Each side
reported unread goal parts on 14 of 140 turns.

Before the diagnostic fix, syntax including errors matched on 124 of
128 and goals including errors matched on 138 of 140. Five distinct turns
differed only in error spelling. Both decoders reached the same dead end
after their end-gather retry. The native worker reported
`RuntimeError: no finished reading` and the portable worker reported
`no finished reading`.

| Corpus record | Words | Diagnostic difference |
| --- | ---: | --- |
| `banking77/0006.csv#66` | 42 | Whole syntax and one goal piece |
| `long-texts/ami/0002.csv#1` | 62 | One goal piece |
| `long-texts/ami/0001.csv#16` | 143 | Whole syntax |
| `long-texts/gutenberg/0001.csv#8` | 270 | Whole syntax |
| `long-texts/gutenberg/0001.csv#7` | 292 | Whole syntax |

Replaying the native syntax piece results on the portable goal pipeline
restored the exact goal response in both goal-error differences. The
292-word Gutenberg input still yielded the same 18 goals on each side.
For the shared rejected piece, both readers reported a coordination with
too few conjuncts.

Commit `907ced3` adds the native prefix to the portable worker's terminal
dead-end diagnostic. All four portable tests passed on the rebuilt
distribution, including a real-input regression comparing both the error
and the retained partial goals.

| Words | Cases | Syntax median ms native / portable | Goal median ms native / portable |
| --- | ---: | ---: | ---: |
| 1–12 | 24 | 99 / 124 | 110 / 162 |
| 13–25 | 24 | 233 / 291 | 245 / 364 |
| 26–40 | 24 | 487 / 585 | 495 / 702 |
| 41–80 | 24 | 1,026 / 1,220 | 1,032 / 1,328 |
| 81–160 | 24 | 2,321 / 2,663 | 2,329 / 2,926 |
| 161+ | 8 | 5,162 / 5,491 | 4,747 / 6,339 |
| Contextual | 12 | — | 346 / 508 |

The median paired portable/native multiplier was 1.20 for syntax and
1.39 for the complete goal pipeline. The syntax p95 was 5,264 ms native
and 5,522 ms portable. The primary run used CPUs 5–9. Its final five
long cases came from parallel jobs pinned to individual CPUs 17–19
with the native noun-kind model set to one thread. Wall times reflect
the sampled machine and concurrent jobs.
