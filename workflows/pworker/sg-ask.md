# sg-ask

The asking route of the semantic-goal training data (owner idea 2026-12-08; `tests/benchmark/semantic-goal/train-ask.mjs`
runs it, one task per line of `webmeet-dataset/syntax/train`). The goal rules have read the line from its judged syntax
circuit; where their goals leave something open (an unresolved thing or a pronoun with candidates in the line, a missing
doer, a missing object, a thing with no word) or bind a pronoun (checked blind), the driver wrote a few short numbered
questions (`ask-lib.mjs questionsOf`). The model answers all questions of a line on one line (`3 | user | 0`): a thing
number of the list, `user`, `assistant`, `0` (not in the text, or not said and not clear) or `none` (a word such as
"it" in "it rains" that refers to nothing). Purpose of the requests: `sop:semantic-train-ask`.

The model phases are pworker batched phases with compact answers (`calibrate` format `lines`): many lines in one call,
one answer line per line; pworker chooses the number of requests per call (its batch-size calibration). Each `validate`
block checks one answer against the closed set of its questions (the count, and per question a number up to the
number of things or one of the words that question allows). An answer still invalid when asked alone ends the task as
unanswerable (nothing is stored for the line). Layout: the instructions (`<prompts>/<kind>.txt`) before the case, the
question (`### question`, `<prompts>/<kind>.q.txt`) after it; the prompts are written by `flow/ask-engine.mjs`. Input
state: `item`, `askItem`, `reverseItem` (the same questions, the things numbered in the reverse order), `qCount`,
`nCands`, `words` (the words each question allows).

1. **ask**: the questions, things in reading order.
2. **askAgain**: the same questions, things in the reverse order (a different phase, so never in the same call). An
   answer counts only when both runs name the same thing (or the same word).
3. **fill** (`sg.ask-fill`): the agreed answers go into the rules' circuits (`ask-lib.mjs fill`): a thing replaces the
   unresolved wire, a doer becomes `agent`, an object or what a state is said of becomes `theme`, a thing with no word
   gets its `concept`; a role the text did not say is marked `inferred=<key>`. Each changed goal must pass the schema,
   form and completeness checks. An agreed answer about a pronoun is also a reference entry (column `refs`).
4. **judge**: the wire-by-wire judge (the prompt of `sg-goal.md`), only on the changed goals and, in each, only on the
   wires the answers touched.
5. **record** (`sg.ask-record`): the verdicts go to the verdict store (`webmeet-dataset/semantic-goal/verdicts/`, rules
   `<judge rules> touched-wires`); the driver stores the accepted goals as training rows.

## begin

### tier:tiny

### batch:true

### onInvalid:unanswerable

### request

```json
{"taskKind": "ask", "temperature": 0, "maxTokens": 600, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{ask.txt}}${askItem}
```

### question

```text
${{ask.q.txt}}
```

### validate

```javascript
const line = (typeof result === 'string' ? result : Array.isArray(result) ? result.join(' | ') : String(result)).replace(/```\w*/g, '').trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = line.trim().replace(/^[-*]\s*/, '').replace(/^ANSWERS?:?\s+/i, '').split('|').map((s) => s.trim().replace(/[.;,]$/, '').replace(/^\d+[.):]\s+(?=\S)/, '').toLowerCase());
if (parts.length !== this.qCount) return 'expected ' + this.qCount + ' answers separated by |, found ' + parts.length;
for (let k = 0; k < parts.length; k++) {
  const p = parts[k];
  if (/^\d{1,3}$/.test(p) && Number(p) <= this.nCands) continue;
  if ((this.words[k] || []).includes(p)) continue;
  return 'answer ' + (k + 1) + ': ' + p + ' (expected a number 0-' + this.nCands + (this.words[k] && this.words[k].length ? ' or ' + this.words[k].join(', ') : '') + ')';
}
return true;
```

### code

```javascript
this.forwardAnswer = result;
this.next('askAgain');
```

## askAgain

### tier:tiny

### batch:true

### onInvalid:unanswerable

### request

```json
{"taskKind": "ask", "temperature": 0, "maxTokens": 600, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{ask.txt}}${reverseItem}
```

### question

```text
${{ask.q.txt}}
```

### validate

```javascript
const line = (typeof result === 'string' ? result : Array.isArray(result) ? result.join(' | ') : String(result)).replace(/```\w*/g, '').trim().split('\n').filter((l) => l.trim()).pop() || '';
const parts = line.trim().replace(/^[-*]\s*/, '').replace(/^ANSWERS?:?\s+/i, '').split('|').map((s) => s.trim().replace(/[.;,]$/, '').replace(/^\d+[.):]\s+(?=\S)/, '').toLowerCase());
if (parts.length !== this.qCount) return 'expected ' + this.qCount + ' answers separated by |, found ' + parts.length;
for (let k = 0; k < parts.length; k++) {
  const p = parts[k];
  if (/^\d{1,3}$/.test(p) && Number(p) <= this.nCands) continue;
  if ((this.words[k] || []).includes(p)) continue;
  return 'answer ' + (k + 1) + ': ' + p + ' (expected a number 0-' + this.nCands + (this.words[k] && this.words[k].length ? ' or ' + this.words[k].join(', ') : '') + ')';
}
return true;
```

### code

```javascript
this.reverseAnswer = result;
this.next('fill');
```

## fill

### tier:null

### host

```json
{"op": "sg.ask-fill", "args": {"item": "${item}", "forward": "${forwardAnswer}", "reverse": "${reverseAnswer}"}}
```

### code

```javascript
if (result.judgeCount) { this.judgeItem = result.judgeItem; this.ids = result.ids; this.next('judge'); }
else this.end({outcome: result.outcome});
```

## judge

### tier:small

### batch:true

### onInvalid:unanswerable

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

### code

```javascript
this.judgeAnswer = result;
this.next('record');
```

## record

### tier:null

### host

```json
{"op": "sg.ask-record", "args": {"item": "${item}", "answer": "${judgeAnswer}"}}
```

### code

```javascript
this.end({outcome: result.outcome});
```
