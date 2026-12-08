# sg-reference

One reference decision of the rules (a pronoun, "the X", "one", a fragment) in a training row, from its judgment to a
training entry of the column `refs` (`tests/benchmark/semantic-goal/train-flow.mjs` runs it, one task per decision).
The model phases are pworker batched phases with compact answers (`calibrate` format `lines`: one line per request,
`WHERE sentence 2 | the first month`, `RIGHT no | the library`, `3`: the place or verdict first, then the words meant, as the
earlier judge answered);
pworker chooses the number of requests per call of each phase (its batch-size calibration); each `validate` block
checks one answer against a closed set. Purpose of the requests: `sop:semantic-train-ref`. Layout of today's prompts: the instructions (`<prompts>/<kind>.txt`) before the case, the question (`### question`,
`<prompts>/<kind>.q.txt`) after it. Instructions are included from `<prompts>/<kind>.txt`
(`flow/packs.mjs`). Input state: `item`, `whereItem`, `rightItem`.

1. **where**: blind, the rules' choice is not shown: where is the thing the word means (same, sentence, message,
   outside, none)?
2. **right**: the rules' choice is shown: is it right (yes, no)?
3. **record** (`sg.record-probe`): the two answers are one judgment in the verdict store (rules
   `reference-probe v1`). A right decision is a training entry when its class agrees with the blind answer
   (train-by-judging.mjs refClass). A wrong decision of a pronoun or pointing word (kind `reference`) is corrected
   below; other kinds end here.
4. **chooseForward**, **chooseReverse**: the numbered candidates (noun phrases of the brainVSS reading of the session,
   whole sentences, NONE, OUTSIDE), forward and reversed (different phases, so never in the same call).
5. **agree** (`sg.ref-fix`): confirmed when both answers name the same candidate and it is not the rules' choice;
   every complete attempt is a judgment in the store (rules `reference-fix v1`), accepted only when confirmed.

## begin

### tier:tiny

### batch:true

### request

```json
{"taskKind": "ref-judge", "temperature": 0, "maxTokens": 1200, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{where.txt}}${whereItem}
```

### question

```text
${{where.q.txt}}
```

### validate

```javascript
const m = /^(?:\d+\s+)?(?:WHERE\s+)?<?([a-z]+)>?[^|]*(?:\|.*)?$/i.exec(String(result).trim().split('\n').filter((l) => l.trim()).pop().trim());
return (!!m && ['same', 'sentence', 'message', 'outside', 'none'].includes(m[1].toLowerCase())) || 'expected WHERE <place> | <the words it means>';
```

### code

```javascript
this.whereAnswer = result;
this.next('right');
```

## right

### tier:tiny

### batch:true

### request

```json
{"taskKind": "ref-judge", "temperature": 0, "maxTokens": 1200, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{right.txt}}${rightItem}
```

### question

```text
${{right.q.txt}}
```

### validate

```javascript
return /^(?:\d+\s+)?(?:RIGHT\s+)?(yes|no)\b\s*(?:\|.*)?$/i.test(String(result).trim().split('\n').filter((l) => l.trim()).pop().trim()) || 'expected RIGHT yes, or RIGHT no | <what it means>';
```

### code

```javascript
this.rightAnswer = result;
this.next('record');
```

## record

### tier:null

### host

```json
{"op": "sg.record-probe", "args": {"item": "${item}", "where": "${whereAnswer}", "right": "${rightAnswer}"}}
```

### code

```javascript
if (!result.fixable) this.end({outcome: result.verdict});
else { this.forwardItem = result.forwardItem; this.reverseItem = result.reverseItem; this.candidates = result.candidates; this.next('chooseForward'); }
```

## chooseForward

### tier:tiny

### batch:true

### request

```json
{"taskKind": "ref-judge", "temperature": 0, "maxTokens": 1200, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{choose.txt}}${forwardItem}
```

### question

```text
${{choose.q.txt}}
```

### validate

```javascript
const s = String(result).trim().split('\n').filter((l) => l.trim()).pop().trim().toUpperCase().replace(/[.;]$/, '').replace(/^ANSWER\s+/, '');
if (s === 'NONE' || s === 'OUTSIDE') return true;
return (/^\d{1,3}$/.test(s) && Number(s) >= 1 && Number(s) <= this.candidates) || 'not a candidate number, NONE or OUTSIDE';
```

### code

```javascript
this.forwardAnswer = result;
this.next('chooseReverse');
```

## chooseReverse

### tier:tiny

### batch:true

### request

```json
{"taskKind": "ref-judge", "temperature": 0, "maxTokens": 1200, "retryCut": false}
```

### calibrate

```json
{"format": "lines"}
```

### template

```text
${{choose.txt}}${reverseItem}
```

### question

```text
${{choose.q.txt}}
```

### validate

```javascript
const s = String(result).trim().split('\n').filter((l) => l.trim()).pop().trim().toUpperCase().replace(/[.;]$/, '').replace(/^ANSWER\s+/, '');
if (s === 'NONE' || s === 'OUTSIDE') return true;
return (/^\d{1,3}$/.test(s) && Number(s) >= 1 && Number(s) <= this.candidates) || 'not a candidate number, NONE or OUTSIDE';
```

### code

```javascript
this.reverseAnswer = result;
this.next('agree');
```

## agree

### tier:null

### host

```json
{"op": "sg.ref-fix", "args": {"item": "${item}", "forward": "${forwardAnswer}", "reverse": "${reverseAnswer}"}}
```

### code

```javascript
this.end({outcome: result.confirmed ? 'fixed' : 'rejected', fix: result.note});
```
