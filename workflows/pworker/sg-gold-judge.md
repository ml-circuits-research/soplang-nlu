# sg-gold-judge

Adjudication of the fixed gold set of the semantic-goal layer (2026-12-08; `tests/benchmark/semantic-goal/gold-set.mjs`).
One row of the job is one batch of about 10 gold turns: `{id, tids, labels, prompt}`. `prompt` holds the judge's rules
(`judge-rules.mjs` with complete wires, and the settled cases of `docs/semantic-goal/form.md`), the task, and each turn
with its candidate goal circuits: `A` from `writer`, `B` from `writer-strong`, `R` from the current goal rules (a circuit
that two candidates wrote the same is shown once, with every label). Virtual model `judge-strong` (Kimi K3 on Copilot
first) answers one JSON object `{"results": {"<turn id>": {"goals": [{"accept": [labels], "sure": true|false,
"fix": "<circuit>", "note": "..."}], "drop": {"<label>": "<why>"}}}}`: the goals the turn has, in order; for each the
candidate circuits that are fully right (several when the rules allow more than one form), or none with a corrected
circuit in `fix`. A batch with no valid answer, even alone, ends with `invalid` and goes to the reading by hand.

## begin

### tier:null

### code

```javascript
this.next('judge');
```

## judge

### tier:"judge-strong"

### request

```json
{"taskKind": "gold-adjudicate", "temperature": 0, "maxTokens": 16000, "retryCut": false}
```

### onInvalid:invalid

### template

```text
${prompt}
```

### validate

```javascript
let v = result;
if (typeof v === 'string') { const a = v.indexOf('{'), b = v.lastIndexOf('}'); try { v = JSON.parse(v.slice(a, b + 1)); } catch (e) { return 'not one JSON object'; } }
const res = v && v.results;
if (!res || typeof res !== 'object') return 'no "results" object';
for (const t of this.tids) {
  const r = res[t];
  if (!r || !Array.isArray(r.goals) || !r.goals.length) return 'turn ' + t + ': no "goals" list';
  for (let k = 0; k < r.goals.length; k++) {
    const g = r.goals[k];
    if (!g || !Array.isArray(g.accept)) return 'turn ' + t + ' goal ' + (k + 1) + ': no "accept" list';
    for (const l of g.accept) if (!this.labels[t].includes(l)) return 'turn ' + t + ' goal ' + (k + 1) + ': ' + l + ' is no candidate of this turn';
    if (!g.accept.length && !(typeof g.fix === 'string' && g.fix.trim().startsWith('@'))) return 'turn ' + t + ' goal ' + (k + 1) + ': accepts nothing and gives no "fix" circuit';
  }
}
return true;
```

### code

```javascript
this.end({ id: this.id, answer: typeof result === 'string' ? result : JSON.stringify(result) });
```

## invalid

### tier:null

### code

```javascript
this.end({ id: this.id, answer: null, invalid: this.invalidAnswer });
```
