# Whole text as one input

Texts: 9; per-message reading of the same texts: 6557 ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| whole k=4 m=1 ctx=none w=128 | 9 (1 failed) | 6150 | 0 | n/a | n/a | 0.0% | 0.0% | 47.7% (163) | 0 / 7 | 23.2% | n/a (0) | 20.8% / 62.0% | - | 116809 | 777 | 2599 |
