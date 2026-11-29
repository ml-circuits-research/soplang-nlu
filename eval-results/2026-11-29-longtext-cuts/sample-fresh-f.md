# Long-text benchmark by concatenation: 2026-11-28-syntax-benchmark-fresh-f

Texts: 51; per-message reading of the same texts: 9061 ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=2 m=0 ctx=none w=128 | 51 | 27462 | 1566 | 98.3% | 99.2% | 50.3% | 49.9% | 17.6% (446) | 0 / 42 | 55.8% | 78.5% (615) | 48.3% / 79.6% | coordination 15, own words 8, relation 4 | 8858 | 618 | 406 |
| stream k=2 m=0 ctx=none w=128 parts read alone | 51 | 27462 | 1566 | 98.3% | 99.2% | 50.3% | 49.9% | 18.4% (468) | 0 / 42 | 62.2% | 99.2% (615) | 51.8% / 79.6% | coordination 15, own words 8, relation 4 | 16523 | 618 | 406 |
