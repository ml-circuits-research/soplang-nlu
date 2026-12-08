# sg-goal

The goal circuits of one training row, from reading and the first judgment to training goals
(`tests/benchmark/semantic-goal/pipeline.mjs`, `train-flow.mjs` and `rewrite-rejected.mjs` run it through
`flow/engine.mjs`, one task per row; owner 2026-12-07, pipeline 2026-12-08).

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

The semantic-goal data pipeline (owner 2026-12-08; `tests/benchmark/semantic-goal/pipeline.mjs submit --rows N
--source train|fresh` submits it as one pworker job and writes `summary.json`). One task per row:

| Phase | What it does |
| --- | --- |
| begin (`sg.read`) | read: a row without circuits is read by our reader (brainVSS syntax, then the goal rules); a row with circuits (the train rows) is not read. Then the program checks on each goal not judged yet: a goal failing them goes to rewrite without a judge call, with the findings |
| judge, recordJudge | virtual model `judge`: one verdict per goal, every wire `ok` or its cause, then `GOAL ok, merged, split or none`; verdicts to the store. Rejected on some wires: rewritten. Rejected as a whole: queued. No valid answer, even alone: the task fails |
| rewrite | virtual model `writer`: the circuit with the wrong wires and their causes; one JSON object |
| check, rewriteAgain, checkAgain | the program checks; a failing rewrite goes once to `writer-strong` with the findings, then is checked again and dropped if it still fails |
| judgeRewrite, recordRewrite | virtual model `judge` on the rewrites; accepted rewrites become training goals |
| repairWire, joinRepair, mergeRepair | a rewrite the judge rejects: `this.fork` one child per wrong wire (a goal wrong as a whole: one child for the goal); each child asks `writer` "fix only wire X, cause Y; keep every other wire" (batched with the children of every row); the join merges each child's wire into the rewrite (`sg.merge-repair`; a failed child leaves its wire as it was), then check and judge again. At most `rounds` repair rounds (default 2) |
| hardJudge, recordHard | a goal still rejected after the repair rounds, or whose repair failed the checks: its newest judged rewrite goes once to `judge-strong` (the hard-case judge, capped in pworker's configuration); accepted, it is stored; else queued with the cause |
| store (`sg.store`) | the row's outcome to the driver (`onStore`): rows, verdicts, accepted circuits, the queue; the driver commits every N rows |

No silent drops. A goal whose judge or writer gave no usable answer (an engine outage, an answer without its verdict, a
repair whose children all failed) ends `unjudged` or `noAnswer`: never counted as judged or as failing the checks, and
asked again in a later run (rewrite-rejected.mjs `attemptedKeys` skips such attempts). A row whose task still fails
after the driver's retries is listed in the run's summary (`unfinished`) and selected again by the next run. A rewrite
may change the goal's type only when a finding names that type as wrong (`g1 wrong type` of the judge, in a repair
round its findings on the rewrite, or `g1: type` of the DeepSeek filter).

Program checks (before any judge call):

| Check | What it catches |
| --- | --- |
| form | schema and form of the circuit, and for a rewrite its completeness (fix-rejected.mjs) |
| case 30 | the reply shown in the last context message written as a stand-in (`concept="reply"` with `possessor=assistant`); `lib/train-filter.mjs` |
| dropped words | a content word of the goal's piece of the input that no goal of the row names (part of speech from the lexicon; the writer may list words it folded into a wire in `"absorbed"`); `lib/content-cover.mjs` |

Virtual models only. The phases name tiers that `flow/engine.mjs` (`virtualModel`, by the request's `taskKind`) turns
into virtual models: `goal-judge-lines` → `judge` (its own task kind: the compact line answer is not the per-wire
answer format pworker checks for `goal-judge`, so engines are not switched off for it), `goal-write` → `writer`, `goal-repair` → `writer`, tier `medium-retry` →
`writer-strong`, `goal-judge-strong` → `judge-strong`. Which engines serve them, their order, fallbacks, parallel calls
and caps are pworker's configuration, never this file. With the `cloud` option every model phase is batched with about
10 rows per call (`batching.<tier>.maxItems`, and each batched phase's fill policy `minFill: 10`, `maxWaitMs: 600000`: a
call waits up to ten minutes for 10 rows, longer than a model call with its queue wait, so the rows of the calls still
running can join; it leaves earlier when no other row can still reach the phase, and when every row waits in some group
the fullest group goes out at once, so the tail never waits for the deadline). A one-minute wait filled calls with 1-3
rows on the run of 2026-12-08 (calls of about a minute, queue waits of minutes). pworker sends several calls at once per engine, and a row without a valid
answer goes back alone (the batch never fails as a whole). The answering engine comes back in `x-pworker-upstream`
and is recorded per verdict (`judge`) and per rewrite (`written_by`). One verdict of `judge` is final; `judge-strong`
sees only goals still rejected after the repairs.

Repair per wire. The repair is a fork/join (pworker `this.fork`): the children run `repairWire` only; their batched calls
are shared with the children of the other rows; `this.children` comes back in the order of the wires.

Preset goals. A row may carry `rejected` (`[{sop, cause}]`): goals another judge already rejected (the DeepSeek filter,
or the case-30 program check). They skip **judge** and go straight to **rewrite** with that cause as the finding.
The judge rules: `SG_JUDGE_RULES` (train rows: the filter's `judge-rules-filter.md`), else the complete rules
(`judge-rules.md`). The writer's instructions add the six most frequent judge causes of the first run, each with a
wrong → right example (`FREQUENT_FAULTS` in `flow/packs.mjs`).

## begin

### tier:null

### host

```json
{"op": "sg.read", "args": {"item": "${item}"}}
```

### code

```javascript
this.verdicts = [];
if (result.askCount) { this.judgeItem = result.judgeItem; this.ids = result.ids; if (result.gold) this.gold = result.gold; this.next('judge'); }
else { this.judgeAnswer = ''; this.next('recordJudge'); }
```

## judge

### tier:small

### batch:true

### minFill:10

### maxWaitMs:600000

### request

```json
{"taskKind": "goal-judge-lines", "temperature": 0, "maxTokens": 2500, "retryCut": false}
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
else { this.outcome = {outcome: result.verdicts}; this.next('store'); }
```

## rewrite

### tier:medium

### batch:true

### minFill:10

### maxWaitMs:600000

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
else if (result.hardCount) { this.hardItem = result.hardItem; this.hardIds = result.hardIds; this.next('hardJudge'); }
else { this.outcome = {outcome: this.verdicts, rewrites: 'none passed the checks'}; this.next('store'); }
```

## rewriteAgain

### tier:"medium-retry"

### batch:true

### minFill:10

### maxWaitMs:600000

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
else if (result.hardCount) { this.hardItem = result.hardItem; this.hardIds = result.hardIds; this.next('hardJudge'); }
else { this.outcome = {outcome: this.verdicts, rewrites: 'none passed the checks'}; this.next('store'); }
```

## judgeRewrite

### tier:small

### batch:true

### minFill:10

### maxWaitMs:600000

### request

```json
{"taskKind": "goal-judge-lines", "temperature": 0, "maxTokens": 2500, "retryCut": false}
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
if (result.repairCount) this.fork(result.repairWires, 'repairWire', {joinAt: 'joinRepair'});
else if (result.hardCount) { this.hardItem = result.hardItem; this.hardIds = result.hardIds; this.next('hardJudge'); }
else { this.outcome = {outcome: this.verdicts, rewrites: result.accepted + ' of ' + result.judged + ' accepted'}; this.next('store'); }
```

## repairWire

### tier:repair

### batch:true

### minFill:10

### maxWaitMs:600000

### request

```json
{"taskKind": "goal-repair", "temperature": 0, "maxTokens": 5000, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{rewrite.txt}}${wireItem}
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
if (typeof v['1'] !== 'string' || !v['1'].trim()) return 'no circuit for goal 1';
return true;
```

### code

```javascript
this.end(result);
```

## joinRepair

### tier:null

### code

```javascript
this.repairAnswers = JSON.stringify(this.children.map((c) => (c.ok ? c.value : null)));
this.next('mergeRepair');
```

## mergeRepair

### tier:null

### host

```json
{"op": "sg.merge-repair", "args": {"item": "${item}", "answers": "${repairAnswers}"}}
```

### code

```javascript
if (result.retryCount) { this.rewriteItem = result.retryItem; this.rewriteCount = result.retryCount; this.next('rewriteAgain'); }
else if (result.judgeCount) { this.rewriteJudgeItem = result.judgeItem; this.rewriteIds = result.ids; this.next('judgeRewrite'); }
else if (result.hardCount) { this.hardItem = result.hardItem; this.hardIds = result.hardIds; this.next('hardJudge'); }
else { this.outcome = {outcome: this.verdicts, rewrites: 'none passed the checks'}; this.next('store'); }
```

## hardJudge

### tier:hard

### batch:true

### minFill:10

### maxWaitMs:600000

### request

```json
{"taskKind": "goal-judge-strong", "temperature": 0, "maxTokens": 2500, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{judge.txt}}${hardItem}
```

### question

```text
${{judge.q.txt}}
```

### validate

```javascript
const text = (typeof result === 'string' ? result : JSON.stringify(result)).replace(/```\w*/g, '').trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = text.trim().replace(/^[-*]\s*/, '').replace(/^\d+\s+(?=\S)/, '').replace(/^ANSWER\s+/i, '').split('|').map((s) => s.trim().replace(/[.;,]$/, ''));
if (parts.length !== this.hardIds.length) return 'expected ' + this.hardIds.length + ' verdicts separated by |, found ' + parts.length;
const causes = ['type', 'role', 'reference', 'missing', 'invented', 'grammar', 'form', 'link'];
for (let k = 0; k < parts.length; k++) {
  const ids = this.hardIds[k], toks = parts[k].replace(/[:=,]/g, ' ').replace(/@/g, '').split(/\s+/).filter(Boolean);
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
this.hardAnswer = result;
this.next('recordHard');
```

## recordHard

### tier:null

### host

```json
{"op": "sg.record-hard", "args": {"item": "${item}", "answer": "${hardAnswer}"}}
```

### code

```javascript
this.outcome = {outcome: this.verdicts, hard: result.accepted + ' of ' + result.judged + ' accepted by the hard-case judge'};
this.next('store');
```

## store

### tier:null

### host

```json
{"op": "sg.store", "args": {"item": "${item}"}}
```

### code

```javascript
this.end({...(this.outcome || {}), stored: result});
```
