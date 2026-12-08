# sg-goal

The goal circuits that the rules (strategies/goal-rules) wrote for one training row, from the first judgment to
training goals (`tests/benchmark/semantic-goal/train-flow.mjs` runs it, one task per row; owner 2026-12-07).

The model phases are pworker batched phases with compact answers (`calibrate` format `lines`): many rows go in one
call, and the model answers one line per row (`3 g1 ok q1 reference GOAL ok | g1 ok GOAL none`: every wire named,
as the earlier judge answered one line per wire; a goal's verdict may also be just `ok`). pworker chooses the number of
requests per call of each phase itself (its batch-size calibration; `expected: gold` is `ok` or `wrong` per goal from a strong judge's
verdicts, compared with the `normalize` form of the answer, set by the driver when every goal of the row has one under the same rules). Each phase's `validate`
block checks one answer on its own against a closed set of values; an invalid answer is asked again in a smaller
group, then alone. Purpose of the requests: `sop:semantic-train-goal` (pworker's fair share is per purpose).
The layout is today's (local-wire-judge.mjs): the instructions (`<prompts>/<kind>.txt`) before the case, the question
(`### question`, `<prompts>/<kind>.q.txt`) after it. The instructions are included from `<prompts>/<kind>.txt` (written by `flow/packs.mjs`, the task's working directory).
The `sg.*` host operations are the driver's own (a client-side runner, not the pworker configuration): they read the
answers, write every verdict to the verdict store (`webmeet-dataset/semantic-goal/verdicts/`, rules of complete wires)
and run our checkers. Input state: `item` (the row's id in the driver), `judgeItem` (the text of the request), `ids`
(the wires to judge of each goal).

1. **judge**: one verdict per goal: every wire `ok` or its cause, then `GOAL ok|merged|split|none` (or just `ok`).
2. **recordJudge** (`sg.record-judge`): verdicts to the store. Per goal: accepted and complete, kept; rejected as a
   whole (`GOAL:…`, or no wrong wire), left out; rejected on some wires, or accepted but incomplete (completeness
   check), rewritten. No valid answer, even alone: the task fails and the goals stay unjudged.
3. **rewrite**: the rules of the form, the wrong wires, the completeness gaps; one JSON object on one line.
4. **check** (`sg.check`, attempt 1): schema, form and completeness checks per rewrite. Failing rewrites go to
   **rewriteAgain** with the checker's findings, then **checkAgain**. A rewrite with the same core as the original,
   or a changed goal type that no judge found wrong, is dropped.
5. **judgeRewrite**, **recordRewrite**: the judge checks the rewrites wire by wire; only accepted rewrites become
   training goals (column `fixed`).
6. **repair** (repair rounds, owner 2026-12-08): a rewrite the judge rejects goes back to the strong writer with the
   original, its rewrite and the judge's cause per wire (and `GOAL` when the goal as a whole is wrong), then through
   **check** and **judgeRewrite** again. At most `rounds` repairs (default 2): at most 3 judge calls per goal. One
   verdict of the judge is final; there is no second judge.

Program checks (`sg.check`, before any judge call; a failing rewrite goes to **rewriteAgain** with the findings, and
after **checkAgain** it is dropped):

| Check | What it catches |
| --- | --- |
| form | schema, form and completeness of the circuit (fix-rejected.mjs) |
| case 30 | the reply shown in the last context message written as a stand-in (`concept="reply"` with `possessor=assistant`); `lib/train-filter.mjs` |
| dropped words | a content word of the goal's piece of the input that no goal of the row names (part of speech from the lexicon; the writer may list words it folded into a wire in `"absorbed"`); `lib/content-cover.mjs` |

Tiers and engines. With the `cloud` option of `flow/engine.mjs` (rewrite-rejected.mjs) the tiers go to pworker's
virtual models, not to Qwen: `small` (judge, judgeRewrite) → `judge` (SWE-2 first), `medium` (rewrite) → `writer`
(Flash first), `medium-retry` (rewriteAgain, repair) → `writer-strong` (SWE-2 first). Every model phase is batched
with about 10 requests per call (`batching.<tier>.maxItems`, option `size`); pworker sends several calls at once per
engine, and an item without a valid answer goes back alone. The answering engine comes back in the
`x-pworker-upstream` header and is recorded per verdict (`judge`) and per rewrite (`written_by`). The judge rules
are the training filter's (`SG_JUDGE_RULES=judge-rules-filter.md`); the writer's instructions add the six most
frequent judge causes of the first run, each with a wrong → right example (`FREQUENT_FAULTS` in `flow/packs.mjs`).

Preset goals. A row may carry `rejected` (`[{sop, cause}]`): goals another judge already rejected (the DeepSeek filter,
or the case-30 program check). They skip **judge** and go straight to **rewrite** with that cause as the finding.

## begin

### tier:small

### batch:true

### request

```json
{"taskKind": "goal-judge", "temperature": 0, "maxTokens": 2500, "retryCut": false}
```

### calibrate

```json
{"format": "lines", "expected": "gold"}
```

### template

```text
${{judge.txt}}${judgeItem}
```

### question

```text
${{judge.q.txt}}
```

### validate

```javascript
const text = (typeof result === 'string' ? result : JSON.stringify(result)).replace(/```\w*/g, '').trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = text.trim().replace(/^[-*]\s*/, '').replace(/^\d+\s+(?=\S)/, '').replace(/^ANSWER\s+/i, '').split('|').map((s) => s.trim().replace(/[.;,]$/, ''));
if (parts.length !== this.ids.length) return 'expected ' + this.ids.length + ' verdicts separated by |, found ' + parts.length;
const causes = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link'];
for (let k = 0; k < parts.length; k++) {
  const ids = this.ids[k], toks = parts[k].replace(/[:=,]/g, ' ').replace(/@/g, '').split(/\s+/).filter(Boolean);
  if (toks.length === 1 && /^ok$/i.test(toks[0])) continue;
  if (toks.length % 2) return 'goal ' + (k + 1) + ': expected pairs <wire> ok|<cause>, then GOAL ok|merged|split|none';
  for (let i = 0; i < toks.length; i += 2) {
    const w = toks[i], v = toks[i + 1].toLowerCase();
    if (/^goal$/i.test(w)) { if (!['ok', 'merged', 'split', 'none'].includes(v)) return 'goal ' + (k + 1) + ': GOAL ' + v + ' (expected ok, merged, split or none)'; continue; }
    if (!ids.includes(w) && !/^[a-z]+\d+$/i.test(w)) return 'goal ' + (k + 1) + ': ' + w + ' is not one of its wires (' + ids.join(' ') + ')';
    if (!(v === 'ok' || causes.includes(v))) return 'goal ' + (k + 1) + ': ' + w + ' ' + v + ' (expected ok or one of ' + causes.join(', ') + ')';
  }
}
return true;
```

### normalize

```javascript
const text = (typeof result === 'string' ? result : JSON.stringify(result)).replace(/```\w*/g, '').trim().split('\n').filter((l) => l.trim()).pop() || '';
return text.trim().replace(/^[-*]\s*/, '').replace(/^\d+\s+(?=\S)/, '').split('|').map((s) => {
  const toks = s.replace(/[:=,]/g, ' ').trim().split(/\s+/).filter(Boolean);
  for (let i = 1; i < toks.length; i += 2) if (toks[i].toLowerCase() !== 'ok') return 'wrong';
  return 'ok';
}).join(' | ');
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
{"taskKind": "goal-write", "temperature": 0, "maxTokens": 5000, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{rewrite.txt}}${rewriteItem}
```

### question

```text
${{rewrite.q.txt}}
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

### tier:"medium-retry"

### batch:true

### request

```json
{"taskKind": "goal-write", "temperature": 0, "maxTokens": 5000, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{rewrite.txt}}${rewriteItem}
```

### question

```text
${{rewrite.q.txt}}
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
{"taskKind": "goal-judge", "temperature": 0, "maxTokens": 2500, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{judge.txt}}${rewriteJudgeItem}
```

### question

```text
${{judge.q.txt}}
```

### validate

```javascript
const text = (typeof result === 'string' ? result : JSON.stringify(result)).replace(/```\w*/g, '').trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = text.trim().replace(/^[-*]\s*/, '').replace(/^\d+\s+(?=\S)/, '').replace(/^ANSWER\s+/i, '').split('|').map((s) => s.trim().replace(/[.;,]$/, ''));
if (parts.length !== this.rewriteIds.length) return 'expected ' + this.rewriteIds.length + ' verdicts separated by |, found ' + parts.length;
const causes = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link'];
for (let k = 0; k < parts.length; k++) {
  const ids = this.rewriteIds[k], toks = parts[k].replace(/[:=,]/g, ' ').replace(/@/g, '').split(/\s+/).filter(Boolean);
  if (toks.length === 1 && /^ok$/i.test(toks[0])) continue;
  if (toks.length % 2) return 'goal ' + (k + 1) + ': expected pairs <wire> ok|<cause>, then GOAL ok|merged|split|none';
  for (let i = 0; i < toks.length; i += 2) {
    const w = toks[i], v = toks[i + 1].toLowerCase();
    if (/^goal$/i.test(w)) { if (!['ok', 'merged', 'split', 'none'].includes(v)) return 'goal ' + (k + 1) + ': GOAL ' + v + ' (expected ok, merged, split or none)'; continue; }
    if (!ids.includes(w) && !/^[a-z]+\d+$/i.test(w)) return 'goal ' + (k + 1) + ': ' + w + ' is not one of its wires (' + ids.join(' ') + ')';
    if (!(v === 'ok' || causes.includes(v))) return 'goal ' + (k + 1) + ': ' + w + ' ' + v + ' (expected ok or one of ' + causes.join(', ') + ')';
  }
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
if (result.repairCount) { this.rewriteItem = result.repairItem; this.rewriteCount = result.repairCount; this.next('repair'); }
else this.end({outcome: this.verdicts, rewrites: result.accepted + ' of ' + result.judged + ' accepted'});
```

## repair

### tier:"medium-retry"

### batch:true

### request

```json
{"taskKind": "goal-write", "temperature": 0, "maxTokens": 5000, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{rewrite.txt}}${rewriteItem}
```

### question

```text
${{rewrite.q.txt}}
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
