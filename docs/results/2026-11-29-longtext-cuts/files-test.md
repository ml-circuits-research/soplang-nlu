# File-consecutive texts, test half

Texts: 43 (half test); per-message reading of the same texts: 6347 ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=2 m=0 ctx=none w=128 | 43 | 16589 | 913 | 97.0% | 98.7% | 53.9% | 51.1% | 15.1% (198) | 0 / 40 | 59.4% | 80.9% (382) | 41.0% / 58.6% | relation 8, coordination 12, own words 7 | 8474 | 598 | 98 |
| stream k=2 m=0 ctx=atlas w=128 | 43 (1 failed) | 15945 | 853 | 97.9% | 98.8% | 52.3% | 49.2% | 14.6% (185) | 0 / 39 | 56.7% | 69.0% (323) | 41.3% / 59.3% | relation 5, coordination 6, own words 7 | 10019 | 598 | 110 |
| stream k=2 m=0 ctx=none w=128 parts read alone | 43 | 16589 | 913 | 97.0% | 98.7% | 53.9% | 51.1% | 15.3% (200) | 1 / 40 | 65.2% | 97.9% (382) | 41.9% / 58.6% | relation 8, coordination 12, own words 7 | 15082 | 625 | 98 |
| stream k=2 m=0 ctx=none w=128 agree=3 | 43 | 16589 | 1151 | 97.1% | 98.5% | 68.0% | 65.9% | 12.6% (165) | 1 / 40 | 63.3% | 85.0% (632) | 43.1% / 58.6% | relation 9, coordination 17, own words 7 | 9747 | 628 | 98 |
| stream k=2 m=0 ctx=none w=128 parts read alone agree=3 | 43 | 16589 | 1151 | 97.1% | 98.5% | 68.0% | 65.9% | 13.0% (170) | 1 / 40 | 69.2% | 96.7% (632) | 44.0% / 58.6% | relation 9, coordination 17, own words 7 | 17379 | 628 | 98 |
