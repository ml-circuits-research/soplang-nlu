# cpu-command

A command of the owner's tools on the CPU, for the glue between the steps of a workflow (decoding pools, joining verdict files,
scoring). The command text is given whole by the workflow; it is run by bash in soplang-nlu.

## parameters

```json
{"command": {"type": "text", "doc": "the shell command"}, "memGiB": {"type": "number", "default": 8}, "stallMinutes": {"type": "int", "default": 120}}
```

## command

```bash
bash -ec ${command}
```

## resources

```json
{"mode": "cpu", "memGiB": "${memGiB}", "stallMinutes": "${stallMinutes}", "priority": "normal", "cwd": "/home/salboaie/work/sopworlds/soplang-nlu"}
```
