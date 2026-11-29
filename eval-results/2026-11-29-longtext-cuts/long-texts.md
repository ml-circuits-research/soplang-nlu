# Real long texts (no labels): paragraph junctions

Texts: 22; per-message reading of the same texts: n/a ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=2 m=0 ctx=none w=128 | 22 | 122716 | 2541 | n/a | n/a | n/a | 31.1% | 44.2% (905) | 0 / 0 | n/a | n/a (0) | n/a / n/a | - | 10409 | 1286 | 4144 |
| stream k=2 m=0 ctx=none w=128 agree=3 | 22 | 122716 | 2687 | n/a | n/a | n/a | 33.1% | 43.4% (889) | 0 / 0 | n/a | n/a (0) | n/a / n/a | - | 10005 | 1316 | 4144 |
