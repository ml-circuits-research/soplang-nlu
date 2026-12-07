# Installed brainVSS replay

Each column covers the same 36 exact prompts. A multi-reading failure carries the error exposed by the public API. The candidate count and literal error for each call are in `$SOP_NLU_RUNS/2026-12-03-public-prompts/diagnostics.jsonl`.

| Public API outcome | Before · greedy | Before · up to 3 | After · greedy | After · up to 3 |
| --- | ---: | ---: | ---: | ---: |
| `RuntimeError: no finished reading` | 13 | 1 | 10 | 0 |
| `invalid circuit: coordination-needs-two-conjuncts` | 6 | 1 | 5 | 1 |
| `invalid circuit: ellipsis-outside-fragment` | 5 | 3 | 5 | 3 |
| `invalid circuit: missing-key` | 4 | 1 | 2 | 0 |
| `invalid circuit: repeated-key` | 6 | 2 | 5 | 3 |
| `invalid circuit: unknown-key` | 2 | 1 | 2 | 1 |
| **No reading** | 36 | 9 | 29 | 8 |
| One or more readings | 0 | 27 | 7 | 28 |

## Input features

The rows overlap. Quotation requires paired straight or curly double quotes or a whitespace-delimited single-quoted span. Markdown indicators are literal backticks in a fence, an asterisk, or a line beginning with a hyphen or plus bullet. Length uses the library word tokenizer. The before/after runs isolate the labelled-line change on the same text and model. The other feature counts describe co-occurrence.

| Feature | Prompts | Before · up to 3 missing | After · greedy missing | After · up to 3 missing |
| --- | ---: | ---: | ---: | ---: |
| Physical newline | 19 | 6 | 12 | 5 |
| Recognized labelled lines | 10 | 2 | 3 | 1 |
| Quotation | 16 | 5 | 15 | 5 |
| Markdown indicators | 8 | 4 | 8 | 4 |
| Over 100 words | 7 | 2 | 5 | 2 |
