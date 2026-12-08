# Priorities of local-LLM and GPU work

This file is the one place that says what goes first on the machine. pworker (the local work scheduler,
see [docs/tools/pworker.md](../docs/tools/pworker.md)) reads it again whenever it changes. The coordinator
does two things: it submits workflows, and it edits this file or runs `pworker priority`. It does not
pause or resume clients by hand.

## Scale

Every piece of work has a priority from 1 to 100. A higher number goes first. The class names are
shorthands for bands at steps of 20. Any value in between can be used for fine tuning.

| Class | Priority |
| --- | --- |
| background | 20 |
| low | 40 |
| normal | 60 |
| high | 80 |
| interactive | 100 |

## Rules

pworker applies these rules in order. Each decision in its log names the rule that fired.

1. **Base priority (P1).** A runtime change (`pworker priority ID N`) comes first; it is logged with who
   made it and when. Next comes this file's entry for the workflow, then for the purpose, then for the
   job kind. After that, the priority the work declared. If none applies, the priority is normal (60).
2. **Deadline (P2).** A workflow whose deadline is less than `urgentHours` away, or already past, gets
   +20 (one band). The maximum is 100.
3. **Aging (P3).** Waiting work gains `step` for every `everyMinutes` it waits. The gain stops just below
   the next band: 20 can reach at most 39, and 65 at most 79. Low work never starves, and it never
   overtakes a higher band.
4. **Order (P4).** Higher effective priority goes first. When two are equal, the one that has waited
   longer goes first.
5. **Qwen slots (P5).** A request may start only while the busy slots stay below the cap for its
   priority. The cap comes from the first matching rule in `slots`; `share` is a fraction of the
   server's slots, and `free` means every slot except the upstream's background reserve. A lower
   priority never gets a larger cap than a higher one. With 16 slots:
   - 80 or higher may take all 16;
   - 40 to 79 may take up to 12;
   - below 40 may take up to 12, and only the slots that are free while nothing higher waits.

   Running requests are never stopped; a change applies to the next start.

   On top of these caps, work below normal (60) uses every slot that normal or higher work does not
   need, while that work's own measured speed (tokens/s per request, read from each answer) stays at
   or above its target (half of the best learned speed). When it falls below the target, work below
   normal gets 2 fewer slots per two-minute window, so the batch gets smaller and each request faster.
   When it is back at the target, work below normal gets every slot the higher work does not need at
   once. One normal request beside many low ones therefore leaves no slot idle (pworker rule
   `concurrency.lowcap`).
6. **Background (P6).** Work below `backgroundBelow` is background:
   - it uses only its share of rate limits;
   - it is never sent elsewhere because of a wait;
   - under memory pressure, its jobs are the first the scheduler pauses.
7. **GPU window (P7).** An exclusive GPU step (training) stops the Qwen server only in these cases:
   - its effective priority is above the highest pending LLM work;
   - or the LLM work has been idle for the scheduler's `window.idleMinutes`.

## Declaration

```json
{
  "purposes": {
    "sop:check*": "interactive",
    "pworker:cli": "interactive",
    "sop:syntax-judge*": 60,
    "sop:semantic-judge*": 60,
    "sop:judge*": 60,
    "sop:label*": "background",
    "sop:datagen*": "background",
    "sop:generate*": "background"
  },
  "kinds": {
    "brainvss-train": 50,
    "segmenter-links-train": 50,
    "brainvss-export-slim": 55,
    "selector-fit": 55,
    "chooser-fit": 55,
    "official-v3-read": 60,
    "syntax-hybrid-judge": 60,
    "cpu-command": 55
  },
  "workflows": {
    "evaluate-c24": {"priority": 65}
  },
  "aging": {"everyMinutes": 10, "step": 1},
  "backgroundBelow": 40,
  "slots": [
    {"min": 80, "share": 1},
    {"min": 40, "share": 0.94},
    {"min": 1, "share": "free"}
  ],
  "urgentHours": 6
}
```

## How to change it

- **For one job, now:** `pworker priority job-… 70` or `pworker priority gpu-… high`. It is logged in the
  job, in `pworker events` and in the decision log.
- **For a whole kind of work:** edit the JSON block above. A broken edit is refused, and the last good
  version stays in force; `pworker status` reports the error.
- **To give a workflow a deadline:** add `"deadline": "2026-12-08T08:00:00Z"` to its entry.
