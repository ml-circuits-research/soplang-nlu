# Where E1c loses against the held-out rVSS (fresh f, 2,581 messages)

Each message is counted at its first failing level, in order: no moves, wire count, wire boundaries (same count,
different word sets), wire types, keys. rVSS circuits were turned into moves with oracle2 `derive` (11 not derivable)
and measured with `measure.py`'s `tree` against the label's moves. Scripts: `derive-circuits.mjs`, `breakdown.py`.

| First failing level | held-out rVSS | E1c (beam 8) | gap |
| --- | ---: | ---: | ---: |
| wire count wrong | 13.7% (too many 5.7, too few 8.0) | 23.9% (too many 10.0, too few 13.9) | 10.2 |
| same count, boundaries wrong | 12.1% | 15.5% | 3.4 |
| grouping right, a wire type wrong | 0.1% | 0.2% | 0.1 |
| grouping and types right, a key wrong | 0.5% | 2.3% | 1.8 |
| all right (moves level) | 73.1% | 58.1% | 15.0 |

Totals (measure.py): grouping exact rVSS 73.7% vs E1c 60.5%; word keys right 97.3% vs 95.4%; word places right 89.4%
vs 82.6%; coordinations found exactly rVSS 66.6%.

Conclusion: about 13.6 of the 15 points are grouping (10.2 the number of wires, 3.4 their boundaries), types almost
none, keys about 1.8.
