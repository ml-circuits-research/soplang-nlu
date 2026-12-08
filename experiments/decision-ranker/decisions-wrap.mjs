// decisions.mjs with decide() recording, for 'reference' decisions, every candidate and the features the rules computed
// (globalThis.__refLog). Offline experiment; see hook.mjs.
import * as real from '../../strategies/goal-rules/decisions.mjs'
export * from '../../strategies/goal-rules/decisions.mjs'
globalThis.__refLog ??= []
const kindOf = n => !n ? null : n.kind
const describe = n => { const r = real.resolved({node: n})?.node ?? n; return !r ? '?' : r.kind === 'attachment' ? 'attachment:' + (r.concept ?? r.cue) : r.kind === 'ref' ? r.word : (r.concept ?? (r.names ?? []).join(' ') ?? '?') }
const seen = new WeakMap()   // memory -> Map(piece|word -> uses so far)
export function decide(memory, kind, candidates, opts = {}) {
  const choice = real.decide(memory, kind, candidates, opts)
  if (kind === 'reference') {
    // 2026-12-08 (ref-filters): candidates of level Infinity are excluded by the rules (logged with a reason): they are
    // recorded apart, as `dropped`, so `cands` stays the list the rules choose from.
    const all = candidates
    candidates = all.filter(c => c.level !== Infinity)
    const dropped = all.filter(c => c.level === Infinity).map(c => ({label: c.label, reasons: c.reasons, part: c.value?.part ?? null, position: c.value?.position ?? null}))
    const parts = memory.parts ?? []
    const at = opts.part?.index ?? null
    globalThis.__refLog.push({word: opts.word ?? null, piece: parts[at]?.text ?? null, part: at, forced: opts.chosen !== undefined ? (opts.chosen?.label ?? null) : undefined,
      dropped, chosen: choice?.label ?? null, chosenIndex: choice ? candidates.indexOf(choice) : -1,
      cands: candidates.map(c => {
        const m = c.value ?? {}, t = m.group ? null : real.resolved({node: m.node})?.node
        return {label: c.label, level: c.level ?? 0, reasons: c.reasons ?? [], weight: c.weight ?? 0, chain: c.chain ?? 0, person: !!c.person, role: m.role ?? null, part: m.part ?? null, position: m.position ?? null,
          piece: parts[m.part]?.text ?? null, number: m.group ? 'plural' : m.number ?? null, group: !!m.group, clause: m.clause === true, attachment: !!m.attachment,
          kind: kindOf(m.node), targetKind: kindOf(t), name: !!(t?.names?.length), personLike: !!m.personLike, turn: m.turn ?? null}
      }),
      // every earlier mention, before the rules' filters (wide list): which of them the rules kept
      wide: (() => {
        const w = String(opts.word ?? '').toLowerCase()
        if (!seen.has(memory)) seen.set(memory, new Map())
        const k = at + '|' + w, use = (seen.get(memory).get(k) ?? 0) + 1; seen.get(memory).set(k, use)
        const own = memory.mentions.filter(m => m.part === at && m.node?.kind === 'ref' && String(m.node.word ?? '').toLowerCase() === w)[use - 1]
        const pos = own?.position ?? Infinity
        const kept = new Map(candidates.map((c, i) => [c.value, i]))
        return memory.mentions.filter(m => m !== own && m.node !== own?.node && (m.part < at || m.part === at && m.position < pos) && !m.attachment).map(m => {
          const t = m.group ? null : real.resolved({node: m.node})?.node
          return {label: m.group ? m.group.map(v => v.word ?? (v.node ? describe(v.node) : v.atom)).join('+') : describe(m.node), rules: kept.has(m) ? kept.get(m) : -1,
            role: m.role ?? null, part: m.part ?? null, position: m.position ?? null, piece: parts[m.part]?.text ?? null, number: m.group ? 'plural' : m.number ?? null,
            group: !!m.group, kind: kindOf(m.node), targetKind: kindOf(t), name: !!(t?.names?.length), personLike: !!m.personLike, personHint: !!m.personHint,
            personEvidence: !!t?.personEvidence, sameClause: !!own && m.clause === own.clause, subjectOfOwn: !!own && m.subjectOf === own.clause}
        })
      })()})
  }
  return choice
}
