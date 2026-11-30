# rVSS streaming on the joined texts of 2026-11-30-official-1

Texts: 8; per-message reading of the same texts: 12196 ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=2 m=0 ctx=none w=128 | 8 | 1523 | 85 | 97.6% | 100.0% | 50.0% | 51.3% | 8.6% (13) | 0 / 6 | 62.0% | 76.9% (39) | 33.8% / 41.9% | relation 2 | 15748 | 581 | 46 |
