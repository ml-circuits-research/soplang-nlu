# sg-goal

The goal circuits that the rules (strategies/goal-rules) wrote for one training row, from the first judgment to
training goals (`tests/benchmark/semantic-goal/train-flow.mjs` runs it, one task per row; owner 2026-12-07).

The model phases are pworker batched phases with compact answers (`calibrate` format `lines`): many rows go in one
call, and the model answers one line per row (`3 g1:ok q1:reference GOAL:ok | g1:ok GOAL:none`: every wire named,
as the earlier judge answered one line per wire). pworker chooses the number of
requests per call of each phase itself (its batch-size calibration; `expected: gold` is the line a strong judge's
verdicts make, set by the driver when every goal of the row has one under the same rules). Each phase's `validate`
block checks one answer on its own against a closed set of values; an invalid answer is asked again in a smaller
group, then alone. Purpose of the requests: `sop:semantic-train-goal` (pworker's fair share is per purpose).
The instructions are included from `<prompts>/<kind>.txt` (written by `flow/packs.mjs`, the task's working directory).
The `sg.*` host operations are the driver's own (a client-side runner, not the pworker configuration): they read the
answers, write every verdict to the verdict store (`webmeet-dataset/semantic-goal/verdicts/`, rules of complete wires)
and run our checkers. Input state: `item` (the row's id in the driver), `judgeItem` (the text of the request), `ids`
(the wires to judge of each goal).

1. **judge**: one verdict per goal: every wire `ok` or its cause, then `GOAL:ok|merged|split|none`.
2. **recordJudge** (`sg.record-judge`): verdicts to the store. Per goal: accepted and complete, kept; rejected as a
   whole (`GOAL:…`, or no wrong wire), left out; rejected on some wires, or accepted but incomplete (completeness
   check), rewritten. No valid answer, even alone: the task fails and the goals stay unjudged.
3. **rewrite**: the rules of the form, the wrong wires, the completeness gaps; one JSON object on one line.
4. **check** (`sg.check`, attempt 1): schema, form and completeness checks per rewrite. Failing rewrites go to
   **rewriteAgain** with the checker's findings, then **checkAgain**. A rewrite with the same core as the original,
   or a changed goal type that no judge found wrong, is dropped.
5. **judgeRewrite**, **recordRewrite**: the judge checks the rewrites wire by wire; only accepted rewrites become
   training goals (column `fixed`).

## begin

### tier:small

### batch:true

### request

```json
{"temperature": 0, "maxTokens": 1500, "retryCut": false}
```

### calibrate

```json
{"format": "lines", "expected": "gold"}
```

### template

```text
${{judge.txt}}${judgeItem}
```

### validate

```javascript
const text = (typeof result === 'string' ? result : JSON.stringify(result)).trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = text.trim().replace(/^\d+\s+(?=\S+:)/, '').split('|').map((s) => s.trim().replace(/[.;]$/, ''));
if (parts.length !== this.ids.length) return 'expected ' + this.ids.length + ' verdicts, found ' + parts.length;
const causes = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link'];
for (let k = 0; k < parts.length; k++) {
  const ids = this.ids[k], toks = parts[k].split(/\s+/);
  if (toks.length !== ids.length + 1) return 'goal ' + (k + 1) + ': expected ' + (ids.length + 1) + ' entries (every wire, then GOAL)';
  for (let i = 0; i < ids.length; i++) {
    const [w, c] = toks[i].split(':'), v = String(c || '').toLowerCase();
    if (w !== ids[i] || !(v === 'ok' || causes.includes(v))) return 'goal ' + (k + 1) + ': ' + toks[i] + ' (expected ' + ids[i] + ':ok or ' + ids[i] + ':<cause>)';
  }
  const [g, gc] = toks[ids.length].split(':'), gv = String(gc || '').toLowerCase();
  if (!/^goal$/i.test(g) || !['ok', 'merged', 'split', 'none'].includes(gv)) return 'goal ' + (k + 1) + ': ' + toks[ids.length] + ' (expected GOAL:ok|merged|split|none)';
}
return true;
```

### code

```javascript
this.judgeAnswer = result;
this.next('recordJudge');
```

## recordJudge

### tier:null

### host

```json
{"op": "sg.record-judge", "args": {"item": "${item}", "answer": "${judgeAnswer}"}}
```

### code

```javascript
this.verdicts = result.verdicts;
if (result.rewriteCount) { this.rewriteItem = result.rewriteItem; this.rewriteCount = result.rewriteCount; this.next('rewrite'); }
else if (result.judgeCount) { this.rewriteJudgeItem = result.judgeItem; this.rewriteIds = result.ids; this.next('judgeRewrite'); }
else this.end({outcome: result.verdicts});
```

## rewrite

### tier:medium

### batch:true

### request

```json
{"temperature": 0, "maxTokens": 5000, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{rewrite.txt}}${rewriteItem}
```

### validate

```javascript
let v = result;
if (typeof v === 'string') { const a = v.indexOf('{'), b = v.lastIndexOf('}'); try { v = JSON.parse(v.slice(a, b + 1)); } catch (e) { return 'not one JSON object'; } }
if (!v || typeof v !== 'object' || Array.isArray(v)) return 'not one JSON object';
for (let k = 1; k <= this.rewriteCount; k++) if (typeof v[String(k)] !== 'string' || !v[String(k)].trim()) return 'no circuit for goal ' + k;
return true;
```

### code

```javascript
this.rewriteAnswer = result;
this.next('check');
```

## check

### tier:null

### host

```json
{"op": "sg.check", "args": {"item": "${item}", "attempt": 1, "answer": "${rewriteAnswer}"}}
```

### code

```javascript
if (result.retryCount) { this.rewriteItem = result.retryItem; this.rewriteCount = result.retryCount; this.next('rewriteAgain'); }
else if (result.judgeCount) { this.rewriteJudgeItem = result.judgeItem; this.rewriteIds = result.ids; this.next('judgeRewrite'); }
else this.end({outcome: this.verdicts, rewrites: 'none passed the checks'});
```

## rewriteAgain

### tier:medium

### batch:true

### request

```json
{"temperature": 0, "maxTokens": 5000, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{rewrite.txt}}${rewriteItem}
```

### validate

```javascript
let v = result;
if (typeof v === 'string') { const a = v.indexOf('{'), b = v.lastIndexOf('}'); try { v = JSON.parse(v.slice(a, b + 1)); } catch (e) { return 'not one JSON object'; } }
if (!v || typeof v !== 'object' || Array.isArray(v)) return 'not one JSON object';
for (let k = 1; k <= this.rewriteCount; k++) if (typeof v[String(k)] !== 'string' || !v[String(k)].trim()) return 'no circuit for goal ' + k;
return true;
```

### code

```javascript
this.rewriteAnswer = result;
this.next('checkAgain');
```

## checkAgain

### tier:null

### host

```json
{"op": "sg.check", "args": {"item": "${item}", "attempt": 2, "answer": "${rewriteAnswer}"}}
```

### code

```javascript
if (result.judgeCount) { this.rewriteJudgeItem = result.judgeItem; this.rewriteIds = result.ids; this.next('judgeRewrite'); }
else this.end({outcome: this.verdicts, rewrites: 'none passed the checks'});
```

## judgeRewrite

### tier:small

### batch:true

### request

```json
{"temperature": 0, "maxTokens": 1500, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{judge.txt}}${rewriteJudgeItem}
```

### validate

```javascript
const text = (typeof result === 'string' ? result : JSON.stringify(result)).trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = text.trim().replace(/^\d+\s+(?=\S+:)/, '').split('|').map((s) => s.trim().replace(/[.;]$/, ''));
if (parts.length !== this.rewriteIds.length) return 'expected ' + this.rewriteIds.length + ' verdicts, found ' + parts.length;
const causes = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link'];
for (let k = 0; k < parts.length; k++) {
  const ids = this.rewriteIds[k], toks = parts[k].split(/\s+/);
  if (toks.length !== ids.length + 1) return 'goal ' + (k + 1) + ': expected ' + (ids.length + 1) + ' entries (every wire, then GOAL)';
  for (let i = 0; i < ids.length; i++) {
    const [w, c] = toks[i].split(':'), v = String(c || '').toLowerCase();
    if (w !== ids[i] || !(v === 'ok' || causes.includes(v))) return 'goal ' + (k + 1) + ': ' + toks[i] + ' (expected ' + ids[i] + ':ok or ' + ids[i] + ':<cause>)';
  }
  const [g, gc] = toks[ids.length].split(':'), gv = String(gc || '').toLowerCase();
  if (!/^goal$/i.test(g) || !['ok', 'merged', 'split', 'none'].includes(gv)) return 'goal ' + (k + 1) + ': ' + toks[ids.length] + ' (expected GOAL:ok|merged|split|none)';
}
return true;
```

### code

```javascript
this.rewriteJudgeAnswer = result;
this.next('recordRewrite');
```

## recordRewrite

### tier:null

### host

```json
{"op": "sg.record-rewrite", "args": {"item": "${item}", "answer": "${rewriteJudgeAnswer}"}}
```

### code

```javascript
this.end({outcome: this.verdicts, rewrites: result.accepted + ' of ' + result.judged + ' accepted'});
```
