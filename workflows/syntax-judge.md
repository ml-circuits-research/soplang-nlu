# syntax-judge

The owner's judging scheme for syntax circuits (2026-12-06) as a pworker task. It replaces the steps of
`eval-results/2026-12-06-noise-revisit/hybrid-judge.sh` and runs them as phases of one durable pworker job. The
job can be paused and resumed, its model requests count on the job, and its progress shows in `pworker status`.

Each pair `{text, sop[, core, form]}` goes through these phases:

1. **todo** (`verdicts.mjs todo`, host operation `verdicts-todo`).
   - Some pairs need no model: the circuit equals the label or a variant of its row, or the store already
     has a verdict for the same (text, core). These are counted and left out.
   - The other pairs go on.
2. **shuffle.** The remaining circuits are mixed with the fixed seed of hybrid-judge.sh, so a batch never
   holds similar circuits.
3. **qwen** (`local-judge/judge.mjs`, host operation `syntax-local-judge`).
   - The local Qwen judge reads every circuit. Its requests go through pworker (`SOP_LLM_URL`) and use the
     priority of the purpose `sop:syntax-judge` in [priorities.md](priorities.md).
   - When Qwen accepts (grade L8), the circuit is accepted. That acceptance stands.
4. **deepseek.** Only Qwen's rejections, and the circuits it gave no answer for, go once to DeepSeek Flash
   (packets by `make-packets.mjs`, judged by `judge-dir.sh` through Vibe, `< /dev/null`).
   - This needs the input `deepseek: true`, and the host operation `deepseek-judge` must be enabled in the
     pworker configuration. Both are off by default.
   - Without them, the rejections stay unjudged: they are counted as `none` and nothing is stored for them.
   - When DeepSeek accepts (L8, L9 or L10), the circuit is accepted. Otherwise it is rejected with
     DeepSeek's grade.
5. **merge.** The verdicts are joined, one line per circuit.
6. **store** (`verdicts.mjs add`, host operation `verdicts-add`).
   - The verdicts go into the dataset's verdict store, `webmeet-dataset/annotations/syntax/v1/judged/<run>.jsonl`.
   - DeepSeek's acceptances that differ from the label become variants (L10) of their rows.
   - No verdict file stays in the work folder.
   - With `mode: "--dry-run"`, the store reports what it would write and writes nothing.

The work folder is the task's working directory. It must hold the pairs file, and it keeps the inputs, the
judges' raw answers and `counts.json`.

```bash
mkdir -p eval-results/2026-12-08-x/judge/seg && cp pairs.jsonl eval-results/2026-12-08-x/judge/seg/
pworker job submit workflows/syntax-judge.md --purpose sop:syntax-judge --cwd eval-results/2026-12-08-x/judge/seg \
  --input '{"pairs": "pairs.jsonl", "run": "2026-12-08-hybrid-x-seg", "mode": "--store", "deepseek": false}' --upstream qwen
pworker wait job-...
```

## begin

### tier:null

### host

```json
{"op": "verdicts-todo", "args": {"pairs": "${pairs}", "output": "todo.jsonl"}}
```

### code

```javascript
if (!result.ok) throw new Error('verdicts.mjs todo failed: ' + (result.stderr || result.stdout || '').slice(-500));
this.todoCounts = (result.stdout || '').trim().split('\n').pop();
this.next('shuffle');
```

## shuffle

### tier:null

### code

```javascript
const rows = (await this.readFile('todo.jsonl')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
let seed = 20261206;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = rows[i]; rows[i] = rows[j]; rows[j] = t; }
await this.writeFile('qwen-in.jsonl', rows.map((r, k) => JSON.stringify({ id: 'q' + k, text: r.text, sop: r.sop, core: r.core, form: r.form })).join('\n') + (rows.length ? '\n' : ''));
this.toJudge = rows.length;
if (!rows.length) { await this.writeFile('counts.json', '{}'); this.end({ todo: this.todoCounts, judged: 0 }); }
else this.next('qwen');
```

## qwen

### tier:null

### host

```json
{"op": "syntax-local-judge", "args": {"input": "qwen-in.jsonl", "output": "qwen-out.jsonl"}}
```

### code

```javascript
if (!result.ok) throw new Error('the local judge failed: ' + (result.stderr || '').slice(-500));
const jl = (t) => t.split('\n').filter(Boolean).map((l) => JSON.parse(l));
const q = new Map(jl(await this.readFile('qwen-out.jsonl')).map((v) => [v.id, v]));
const rejected = jl(await this.readFile('qwen-in.jsonl')).filter((r) => { const v = q.get(r.id); return !v || v.grade !== 'L8'; });
await this.writeFile('rejected.jsonl', rejected.map((r) => JSON.stringify({ text: r.text, core: r.core, sop: r.sop })).join('\n') + (rejected.length ? '\n' : ''));
this.rejected = rejected.length;
this.next(rejected.length && this.deepseek === true ? 'packets' : 'merge');
```

## packets

### tier:null

### host

```json
{"op": "deepseek-packets", "args": {"output": "ds", "pairs": "rejected.jsonl"}}
```

### code

```javascript
if (!result.ok) throw new Error('make-packets failed: ' + (result.stderr || '').slice(-500));
this.next('deepseek');
```

## deepseek

### tier:null

### host

```json
{"op": "deepseek-judge", "args": {"packets": "ds"}}
```

### code

```javascript
if (!result.ok) throw new Error('the DeepSeek judge failed: ' + (result.stderr || '').slice(-500));
this.next('merge');
```

## merge

### tier:null

### code

```javascript
const jl = (t) => t.split('\n').filter(Boolean).map((l) => JSON.parse(l));
const read = async (p) => { try { return jl(await this.readFile(p)); } catch { return []; } };
const ds = new Map();
const files = new Map();
for (const r of await read('ds/index.jsonl')) {
  if (!files.has(r.file)) files.set(r.file, new Map((await read('ds/' + r.file.replace('.csv', '.verdicts.jsonl'))).map((v) => [v.n, v])));
  const v = files.get(r.file).get(r.n);
  if (v) ds.set(r.text + '\u0000' + r.core, v);
}
const q = new Map((await read('qwen-out.jsonl')).map((v) => [v.id, v]));
const out = [];
const c = { qwenAccept: 0, deepseekAccept: 0, deepseekReject: 0, none: 0 };
for (const r of await read('qwen-in.jsonl')) {
  const v = q.get(r.id);
  if (v && v.grade === 'L8') { out.push({ text: r.text, sop: r.sop, grade: 'L8', note: 'accepted (local Qwen judge)', judge: 'qwen' }); c.qwenAccept++; continue; }
  const d = ds.get(r.text + '\u0000' + r.core);
  if (!d) { c.none++; continue; }
  const acc = ['L8', 'L9', 'L10'].includes(d.grade);
  if (acc) c.deepseekAccept++; else c.deepseekReject++;
  out.push({ text: r.text, sop: r.sop, grade: d.grade, note: (d.note ?? '') + (v ? ' | qwen: ' + (v.note ?? v.grade) : ''), judge: 'qwen+deepseek-v4-1-flash-1017' });
}
await this.writeFile('new-verdicts.jsonl', out.map((r) => JSON.stringify(r)).join('\n') + (out.length ? '\n' : ''));
await this.writeFile('counts.json', JSON.stringify(c));
this.counts = c;
this.next(out.length ? 'store' : 'finish');
```

## store

### tier:null

### host

```json
{"op": "verdicts-add", "args": {"verdicts": "new-verdicts.jsonl", "run": "${run}", "mode": "${mode}"}}
```

### code

```javascript
if (!result.ok) throw new Error('verdicts.mjs add failed: ' + (result.stderr || '').slice(-500));
this.stored = (result.stdout || '').trim().split('\n').pop();
if (this.mode !== '--dry-run') await this.removeFile('new-verdicts.jsonl');
this.next('finish');
```

## finish

### tier:null

### code

```javascript
this.end({ todo: this.todoCounts, judged: this.toJudge, rejectedByQwen: this.rejected, counts: this.counts, stored: this.stored ?? null, mode: this.mode });
```
