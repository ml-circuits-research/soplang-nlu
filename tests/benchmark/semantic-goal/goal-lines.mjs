// The writers' answer format: JSON lines {"goal": <n>, "circuit": "<wires joined by \n>"} (write-rare.mjs, fix-rejected.mjs,
// engine-tasks.mjs). Two readings, the larger counts:
//   strict  one JSON object a line (what the local Qwen answers);
//   lenient the GitHub Copilot CLI prints its answer wrapped at about 100 columns and drops the backslash of \" (so the
//           JSON lines do not parse): the circuits are read between {"goal": n, "circuit": " and "}, a wrap is read as a
//           space and a literal \n as a line break.
// A clean answer reads the same as before: the lenient reading wins only when it finds more circuits than the strict one.

/** -> [{goal: number|null, circuit}] (circuit trimmed, \r removed; empty circuits left out unless keepEmpty: fix-rejected.mjs
 * kept a strict line with an empty circuit, which then fails the checks). */
export function readGoalLines(answer, {keepEmpty = false} = {}) {
  const text = String(answer ?? '').replace(/\r/gu, '')
  const strict = []
  for (const line of text.split('\n')) {
    const s = line.trim()
    if (!s.startsWith('{')) continue
    let v; try { v = JSON.parse(s) } catch { continue }
    if (typeof v?.circuit !== 'string' || (!keepEmpty && !v.circuit.trim())) continue
    strict.push({goal: Number.isFinite(Number(v.goal)) && v.goal !== null && v.goal !== '' ? Number(v.goal) : null, circuit: v.circuit.trim(),
      ...(Array.isArray(v.absorbed) ? {absorbed: v.absorbed.map(String)} : {})})   // absorbed: words left out on purpose (rewrite-rejected.mjs)
  }
  const loose = []
  for (const m of text.matchAll(/\{\s*"goal"\s*:\s*(\d+)\s*,\s*"circuit"\s*:\s*"([\s\S]*?)"\s*\}\s*(?=\{\s*"goal"|$)/gu)) {
    const c = m[2].replace(/\s*\n\s*/gu, ' ').replace(/\\"/gu, '"').split('\\n').map(l => l.trim()).filter(Boolean).join('\n')
    if (c) loose.push({goal: Number(m[1]), circuit: c})
  }
  return loose.length > strict.length ? loose : strict
}
