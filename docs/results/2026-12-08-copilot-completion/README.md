# Copilot code completion as a semantic-goal judge (2026-12-08)

Can GitHub Copilot's code-completion service (the inline suggestions of an editor, which use no premium requests) take
the fast goal-judge work? Short answer: it is very fast and showed no limits, but it agrees with the truth on only about
60% of goals, the level of the local Qwen and below Copilot chat (70%). It is not good enough to judge alone.

## How completion mode is reached

| Step | What |
| --- | --- |
| Client | The official `@github/copilot-language-server` 1.578.0 (npm, owner approved 2026-12-08), installed with `--omit=optional --ignore-scripts` in `<workspace>/local-llm/copilot-language-server/` (91 MB, outside the repos). It runs on Node (`dist/language-server.js --stdio`); no native, CLI or SDK parts were needed. |
| Sign-in | The server does not see the Copilot CLI login: one device-flow sign-in (`copilot-completion-judge.mjs signin`, the owner entered the code on github.com). The server keeps the login itself; the script never reads a token. |
| Call | `textDocument/inlineCompletion` (invoked) at the end of a document, one language-server process per parallel lane. |
| Tool | `tests/benchmark/semantic-goal/copilot-completion-judge.mjs` (`status`, `signin`, `run --n 20\|100 --jobs k [--shots n] [--rules short]`); data in `$SOP_NLU_LOCAL_DATA/semantic-goal/copilot-completion/`. A prototype for a later pworker adapter. |

## How the judge is framed

The judge is a Python file to complete: the instructions and the full judge rules (`judge-rules.md` with the
completeness rule) as comments, a `Case(context, input, goal, verdict)` type, then solved cases (truth items that are not
calibration items: half fine with `verdict="ok"`, half wrong with `verdict="wrong <cause>: <reviewer's reason>"`), then
the item with an open `verdict="`. One goal per call, one verdict per goal (the truth is given per goal). Items and truth:
the 100 goals of `engine-screen/calib-100-keys.json` (53 wrong, 47 fine; answering "ok" to all gives 47%).

## Results

| Run | Goals | Agreement | Precision "wrong" | Recall "wrong" | s a call | wall |
| --- | --- | --- | --- | --- | --- | --- |
| 1 thread | 20 | 65% | 100% | 22% | 0.48 | 11 s |
| 3 threads | 20 | 65% | 100% | 22% | 0.53 | 5 s |
| 4 threads | 20 | 55% | - | 0% | 0.63 | 5 s |
| 1 thread | 100 | 60% | 78% | 34% | 0.61 | 62 s |
| 3 threads | 100 | 61% | 73% | 42% | 0.55 | 20 s |
| 4 threads | 100 | 58% | 74% | 32% | 0.68 | 20 s |
| 3 threads, rules digest only | 100 | 61% | 75% | 40% | 0.47 | 18 s |
| 3 threads, 12 solved cases | 100 | 64% | 70% | 57% | 0.68 | 25 s |
| For comparison (engine screen): Copilot chat | 100 | 70% | 65% | 96% | 17.1 | |
| Devin Flash | 100 | 79% | 77% | 87% | 36.4 | |
| Qwen (local) | 100 | 60% | 78% | 34% | 17.3 | |
| DeepSeek v4.1 flash | 100 | 90% | 84% | 100% | | |

- Every answer followed the format (no item without a verdict). The same prompt gives different answers between runs
  (the 20 at 4 threads said "ok" to all): the service does not answer deterministically.
- Speed: about 0.5-0.7 s a call; 100 goals in 20 s with 3-4 threads (about 300 goals a minute), 30-70 times faster than
  the chat engines.
- Limits: 560 calls in all, no error, no 429, no warning status from the server. The language server reports no quota
  or usage for completions (only sign-in status), so the remaining allowance cannot be seen.
- The model leans to "ok": it misses most wrong goals (recall 32-57%). More solved wrong cases close to the item raised
  recall (57%) at some precision cost; the full rules versus a short digest made no difference (the client probably cuts
  the start of a 21,000-character document anyway).
- Read by hand (6 outputs, run with 12 solved cases): the reasons are fluent and sometimes to the point ("'these words'
  should be an attachment, not a property of 'song'"), sometimes invented (a fine goal rejected with "'expand and
  invent more details' is a task, not a theme of 'invent'"). Missed wrong goals include a `continue` task with no
  theme (the text to continue is left out).

## Recommendation

Do not use completion mode as a judge on its own: at 60-64% agreement it is no better than the local Qwen. Its precision
on "wrong" (70-78%) and its speed make it usable only as a cheap first pass that flags likely-wrong goals for a stronger
judge, never to accept goals. Copilot chat, Devin Flash or the consensus pool stay the judges.
