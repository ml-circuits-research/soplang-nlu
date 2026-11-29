# Long-text benchmark by concatenation: 2026-11-28-syntax-benchmark-fresh-f

Texts: 51; per-message reading of the same texts: 9061 ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=2 m=0 ctx=none w=128 | 51 | 27462 | 1566 | 98.3% | 99.2% | 50.3% | 49.9% | 17.6% (446) | 0 / 42 | 55.8% | 78.5% (615) | 48.3% / 79.6% | coordination 15, own words 8, relation 4 | 8858 | 618 | 406 |
| stream k=2 m=0 ctx=none w=128 parts read alone | 51 | 27462 | 1566 | 98.3% | 99.2% | 50.3% | 49.9% | 18.4% (468) | 0 / 42 | 62.2% | 99.2% (615) | 51.8% / 79.6% | coordination 15, own words 8, relation 4 | 16523 | 618 | 406 |
| stream k=2 m=0 ctx=none w=128 agree=3 | 51 | 27462 | 1990 | 97.7% | 99.0% | 63.5% | 62.9% | 14.4% (365) | 0 / 42 | 59.9% | 82.0% (1060) | 52.1% / 79.6% | coordination 31, relation 5, other 1, own words 9 | 8685 | 654 | 406 |
| stream k=2 m=0 ctx=none w=128 parts read alone agree=3 | 51 | 27462 | 1990 | 97.7% | 99.0% | 63.5% | 62.9% | 15.1% (383) | 0 / 42 | 67.4% | 98.7% (1060) | 56.4% / 79.6% | coordination 31, relation 5, other 1, own words 9 | 15845 | 654 | 406 |
