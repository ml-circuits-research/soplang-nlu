# Real long texts (no labels): paragraph junctions

Texts: 22; per-message reading of the same texts: n/a ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=2 m=0 ctx=none w=128 | 22 (11 failed) | 50653 | 895 | n/a | n/a | n/a | 24.4% | 59.6% (571) | 0 / 0 | n/a | n/a (0) | n/a / n/a | - | 9352 | 1285 | 2821 |
| stream k=2 m=0 ctx=none w=128 agree=3 | 22 (11 failed) | 50653 | 935 | n/a | n/a | n/a | 25.9% | 58.5% (560) | 0 / 0 | n/a | n/a (0) | n/a / n/a | - | 9116 | 1308 | 2821 |
