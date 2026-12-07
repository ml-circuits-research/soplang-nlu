# dev half

Texts: 39 (half dev); per-message reading of the same texts: 6200 ms per 1,000 words.

| Configuration | Texts | Words | Cuts | Cut precision | Cut precision vs own per-message reading | Safe-cut recall | Junctions found | Junction merges | = separate (texts) | = separate (messages) | = separate (messages cut on both sides) | = label, streamed / separate (messages) | Unsafe cuts by kind | ms / 1,000 words | Peak RSS MB | Longest part |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| stream k=0 m=0 ctx=none w=128 | 39 | 16509 | 198 | 91.9% | 93.4% | 10.0% | 9.9% | 34.0% (467) | 2 / 35 | 40.6% | 71.4% (56) | 34.0% / 71.3% | coordination 12, own words 1, relation 3 | 43091 | 692 | 772 |
| stream k=0 m=1 ctx=none w=128 | 39 | 16509 | 185 | 95.1% | 96.2% | 9.6% | 9.4% | 34.1% (468) | 2 / 35 | 39.5% | 72.2% (54) | 33.1% / 71.3% | own words 1, coordination 8 | 55657 | 692 | 1336 |
| stream k=0 m=2 ctx=none w=128 | 39 | 16509 | 171 | 94.7% | 95.9% | 8.9% | 8.4% | 35.5% (488) | 2 / 35 | 38.1% | 74.0% (50) | 31.9% / 71.3% | coordination 8, own words 1 | 51176 | 692 | 1336 |
| stream k=0 m=4 ctx=none w=128 | 39 | 16509 | 125 | 91.2% | 93.6% | 6.2% | 6.8% | 36.0% (494) | 2 / 35 | 37.6% | 72.7% (33) | 31.8% / 71.3% | coordination 11 | 63846 | 692 | 1336 |
| stream k=2 m=0 ctx=none w=128 | 39 | 16509 | 857 | 97.5% | 98.6% | 45.8% | 41.6% | 18.9% (259) | 2 / 35 | 58.3% | 79.2% (264) | 48.3% / 71.3% | coordination 14, own words 3, relation 4 | 9801 | 692 | 176 |
| stream k=2 m=1 ctx=none w=128 | 39 | 16509 | 828 | 97.6% | 98.7% | 44.2% | 39.8% | 20.5% (282) | 2 / 35 | 57.1% | 80.5% (241) | 47.8% / 71.3% | coordination 15, own words 2, relation 3 | 10081 | 692 | 176 |
| stream k=2 m=2 ctx=none w=128 | 39 | 16509 | 784 | 97.3% | 98.5% | 41.8% | 37.2% | 19.1% (263) | 2 / 35 | 57.5% | 84.1% (214) | 47.9% / 71.3% | coordination 15, own words 2, relation 4 | 10801 | 692 | 292 |
| stream k=2 m=4 ctx=none w=128 | 39 | 16509 | 648 | 97.8% | 98.6% | 34.7% | 28.4% | 19.4% (267) | 2 / 35 | 54.6% | 84.8% (125) | 45.2% / 71.3% | coordination 11, own words 1, relation 2 | 11983 | 692 | 292 |
| stream k=4 m=0 ctx=none w=128 | 39 | 16509 | 907 | 96.7% | 98.3% | 48.0% | 45.8% | 18.7% (257) | 2 / 35 | 58.3% | 80.9% (330) | 48.2% / 71.3% | coordination 19, own words 4, relation 7 | 10497 | 692 | 176 |
| stream k=4 m=1 ctx=none w=128 | 39 | 16509 | 876 | 96.8% | 98.4% | 46.4% | 43.8% | 20.0% (275) | 2 / 35 | 57.5% | 81.0% (306) | 47.9% / 71.3% | coordination 20, own words 2, relation 6 | 10642 | 692 | 176 |
| stream k=4 m=2 ctx=none w=128 | 39 | 16509 | 810 | 96.9% | 98.5% | 43.0% | 39.7% | 20.0% (275) | 2 / 35 | 56.5% | 82.6% (258) | 47.0% / 71.3% | coordination 18, own words 2, relation 5 | 11845 | 692 | 292 |
| stream k=4 m=4 ctx=none w=128 | 39 | 16509 | 652 | 98.0% | 98.8% | 35.0% | 29.8% | 20.0% (275) | 2 / 35 | 54.3% | 83.1% (154) | 44.8% / 71.3% | coordination 9, own words 1, relation 3 | 13999 | 692 | 292 |
| stream k=8 m=0 ctx=none w=128 | 39 | 16509 | 930 | 96.7% | 98.7% | 49.2% | 46.9% | 22.3% (306) | 2 / 35 | 55.7% | 81.3% (337) | 45.8% / 71.3% | coordination 21, own words 3, relation 7 | 13864 | 692 | 215 |
| stream k=8 m=1 ctx=none w=128 | 39 | 16509 | 902 | 96.7% | 98.8% | 47.8% | 45.1% | 22.6% (311) | 2 / 35 | 55.4% | 82.2% (315) | 45.6% / 71.3% | coordination 21, own words 2, relation 7 | 13458 | 692 | 215 |
| stream k=8 m=2 ctx=none w=128 | 39 | 16509 | 841 | 97.3% | 98.8% | 44.8% | 41.6% | 22.8% (313) | 2 / 35 | 54.1% | 83.3% (276) | 44.7% / 71.3% | coordination 17, own words 2, relation 4 | 14174 | 692 | 292 |
| stream k=8 m=4 ctx=none w=128 | 39 | 16509 | 688 | 97.7% | 99.0% | 36.8% | 32.2% | 21.4% (294) | 2 / 35 | 53.3% | 85.1% (168) | 44.2% / 71.3% | relation 2, coordination 13, own words 1 | 14561 | 692 | 292 |
| stream k=2 m=0 ctx=none w=128 agree=0 | 39 | 16509 | 1740 | 93.9% | 96.6% | 89.4% | 87.6% | 11.2% (154) | 2 / 35 | 67.2% | 84.9% (1101) | 53.2% / 71.3% | relation 34, coordination 59, own words 11, other 3 | 7677 | 628 | 114 |
| stream k=2 m=0 ctx=none w=128 agree=3 | 39 | 16509 | 1267 | 96.9% | 98.7% | 67.3% | 65.6% | 14.1% (194) | 2 / 35 | 64.4% | 88.1% (662) | 52.2% / 71.3% | coordination 27, own words 4, relation 8 | 8295 | 628 | 176 |
