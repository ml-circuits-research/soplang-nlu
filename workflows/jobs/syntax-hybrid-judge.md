# syntax-hybrid-judge

LLM judging of syntax circuits by the owner's scheme (`eval-results/2026-12-06-noise-revisit/hybrid-judge.sh`): the local Qwen
judge decides, its rejections go once to DeepSeek. Its Qwen calls go through pworker (SOP_LLM_URL), so they are queued at the
`normal` priority, count on the purpose `sop:syntax-judge` and wait during a GPU window. A CPU step for the scheduler.

## parameters

```json
{"todo": {"type": "path", "doc": "the pairs without a verdict (verdicts.mjs todo / todo.mjs)"}, "work": {"type": "path", "doc": "the judge's work folder (verdicts.jsonl)"}, "log": {"type": "path"}}
```

## command

```bash
bash eval-results/2026-12-06-noise-revisit/hybrid-judge.sh ${todo} ${work} >> ${log} 2>&1
```

## inputs

```json
{"todo": "${todo}"}
```

## resources

```json
{"mode": "cpu", "memGiB": 2, "stallTimeoutMs": 14400000, "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu",
 "env": {"SOP_LLM_URL": "http://127.0.0.1:18080/u/qwen", "SOP_LLM_PURPOSE": "sop:syntax-judge", "SOP_LLM_PRIORITY": "normal"}}
```

## outputs

```json
["${work}/verdicts.jsonl"]
```

## checks

```json
[{"type": "exists", "path": "${work}/verdicts.jsonl"}]
```
