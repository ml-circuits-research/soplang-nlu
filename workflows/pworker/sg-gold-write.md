# sg-gold-write

Two independent writers for the fixed gold set of the semantic-goal layer (2026-12-08; `tests/benchmark/semantic-goal/gold-set.mjs`).
One row of the job is one batch of about 10 gold turns: `{id, ns, prompt}`, where `prompt` is the writer's fixed head
(`write-goals.mjs` `head()`: the judge's rules of the form, the settled cases, the keys, the examples) followed by the
turns as JSON lines `{n, context, input}`. The same prompt goes to virtual model `writer` (Flash first) and then to
`writer-strong` (SWE-2 first); neither sees the other's answer. Each answer is one JSON line per turn
`{"n": <n>, "goals": ["<circuit>", ...]}`; the validate block asks again when a turn is missing. A writer that still gives
no valid answer leaves that writer's circuits empty for the batch (`invalidA` / `invalidB`), never the row.

## begin

### tier:null

### code

```javascript
this.next('writeA');
```

## writeA

### tier:writer

### request

```json
{"taskKind": "gold-write", "temperature": 0, "maxTokens": 16000, "retryCut": false}
```

### onInvalid:invalidA

### template

```text
${prompt}
```

### validate

```javascript
const text = typeof result === 'string' ? result : JSON.stringify(result);
const got = new Set();
for (const line of text.split('\n')) { const s = line.trim(); if (!s.startsWith('{')) continue; try { const v = JSON.parse(s); if (Array.isArray(v.goals) && v.goals.length && v.goals.every((g) => typeof g === 'string')) got.add(Number(v.n)); } catch (e) {} }
const missing = this.ns.filter((n) => !got.has(n));
if (missing.length) return 'no valid JSON line {"n", "goals"} for rows ' + missing.join(', ');
return true;
```

### code

```javascript
this.a = typeof result === 'string' ? result : JSON.stringify(result);
this.next('writeB');
```

## invalidA

### tier:null

### code

```javascript
this.a = ''; this.invalidA = this.invalidAnswer;
this.next('writeB');
```

## writeB

### tier:"writer-strong"

### request

```json
{"taskKind": "gold-write", "temperature": 0, "maxTokens": 16000, "retryCut": false}
```

### onInvalid:invalidB

### template

```text
${prompt}
```

### validate

```javascript
const text = typeof result === 'string' ? result : JSON.stringify(result);
const got = new Set();
for (const line of text.split('\n')) { const s = line.trim(); if (!s.startsWith('{')) continue; try { const v = JSON.parse(s); if (Array.isArray(v.goals) && v.goals.length && v.goals.every((g) => typeof g === 'string')) got.add(Number(v.n)); } catch (e) {} }
const missing = this.ns.filter((n) => !got.has(n));
if (missing.length) return 'no valid JSON line {"n", "goals"} for rows ' + missing.join(', ');
return true;
```

### code

```javascript
this.end({ id: this.id, a: this.a, b: typeof result === 'string' ? result : JSON.stringify(result), invalidA: this.invalidA || null });
```

## invalidB

### tier:null

### code

```javascript
this.end({ id: this.id, a: this.a, b: '', invalidA: this.invalidA || null, invalidB: this.invalidAnswer });
```
