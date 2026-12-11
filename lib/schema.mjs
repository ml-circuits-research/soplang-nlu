// Schemas and the generic circuit checker (docs/reference/namespaces.md). A schema is a SOP circuit of core.module,
// core.type and core.slot wires; schemas/core/schema.sop is the schema of schemas. loadSchema reads one, checkSchema
// checks one against the schema of schemas and the naming rules, checkCircuit checks a circuit against a schema:
// types, keys, value kinds, enum values and references. What is particular to a layer (alignment of the words of
// a syntax circuit, one word per value in a goal circuit) stays in that layer's checker, which calls this one.
import {readFileSync} from 'node:fs'

const CORE_TEXT = readFileSync(new URL('../schemas/core/schema.sop', import.meta.url), 'utf8')

/** One wire per line: [{id, type, slots: [[key, raw]]}]. Comment lines (#) and blank lines are skipped. */
export function parseWires(sop) {
  return sop.split('\n').map((line, index) => [line, index]).filter(([line]) => line.trim() && !line.trimStart().startsWith('#')).map(([line, index]) => {
    const head = /^@([A-Za-z0-9_.-]+)\s+([A-Za-z][A-Za-z0-9_.-]*)(?=\s|$)/u.exec(line)
    if (!head) throw new SyntaxError(`Line ${index + 1} is not a wire: ${line.slice(0, 40)}`)
    const rest = line.slice(head[0].length)
    const slots = [...rest.matchAll(/\s+([a-z_]+)=("(?:[^"\\]|\\.)*"|[^\s"]+)/gu)]
    if (slots.reduce((sum, match) => sum + match[0].length, 0) !== rest.trimEnd().length) throw new SyntaxError(`Line ${index + 1} has text that is no key=value pair`)
    return {id: head[1], type: head[2], slots: slots.map(match => [match[1], match[2]])}
  })
}

/** The kind of a raw value: string ("…"), ref ($id), integer, decimal (a number with a fractional part, 2.5) or atom. */
export const valueKind = raw => raw.startsWith('"') ? 'string' : raw.startsWith('$') ? 'ref' : /^-?\d+$/u.test(raw) ? 'integer' : /^-?\d*\.\d+$/u.test(raw) ? 'decimal' : 'atom'

/** The namespace prefix of a type name: everything before its last dot ("semantic-goal.query" -> "semantic-goal"). */
export const namespaceOf = type => type.includes('.') ? type.slice(0, type.lastIndexOf('.')) : ''

/**
 * Read a schema text: {module: {id, name, version, exports}, types: {name: {closed, extends, exported, slots, order}},
 * wires}. A type's slots include those of the types it extends (theirs first); order is the key order.
 * Each slot is {key, kinds, options, targets, many, required, present, head, arguments}; a type's content lists its content
 * keys (its own, or those of the types it extends). Throws on text that is no circuit.
 */
export function loadSchema(text) {
  const wires = parseWires(text)
  const all = (wire, key) => wire.slots.filter(([k]) => k === key).map(([, raw]) => raw)
  const moduleWire = wires.find(wire => wire.type === 'core.module')
  const module = moduleWire ? {id: moduleWire.id, name: all(moduleWire, 'name')[0], version: Number(all(moduleWire, 'version')[0] ?? NaN),
    exports: all(moduleWire, 'exports')} : null
  const own = {}
  for (const wire of wires.filter(w => w.type === 'core.type')) {
    const name = all(wire, 'of')[0]
    own[name] = {closed: all(wire, 'closed')[0] !== 'false', extends: all(wire, 'extends'), content: all(wire, 'content'), slots: {}, order: []}
  }
  for (const wire of wires.filter(w => w.type === 'core.slot')) {
    const [of] = all(wire, 'of'), [key] = all(wire, 'key')
    if (!own[of]) continue
    own[of].slots[key] ??= {key, kinds: all(wire, 'kind'), options: all(wire, 'enum'), targets: all(wire, 'type'),
      many: all(wire, 'many')[0] === 'true', required: all(wire, 'required')[0] === 'true', present: all(wire, 'present')[0] === 'true',
      head: all(wire, 'head')[0] === 'true', arguments: all(wire, 'argument')}
    if (!own[of].order.includes(key)) own[of].order.push(key)
  }
  const types = {}
  const resolve = (name, seen = new Set()) => {
    if (types[name]) return types[name]
    const type = own[name]
    if (!type || seen.has(name)) return null
    seen.add(name)
    const slots = {}, order = []
    for (const parent of type.extends) {
      const base = resolve(parent, seen)
      if (!base) continue
      for (const key of base.order) if (!slots[key]) { slots[key] = base.slots[key]; order.push(key) }
    }
    for (const key of type.order) if (!slots[key]) { slots[key] = type.slots[key]; order.push(key) }
    const prefix = module?.name ? module.name + '.' : null
    // Content keys: the type's own, else those of the first type it extends that has some.
    const content = type.content.length ? type.content : type.extends.map(parent => types[parent]?.content ?? []).find(c => c.length) ?? []
    return (types[name] = {closed: type.closed, extends: type.extends, slots, order, content,
      exported: Boolean(prefix && name.startsWith(prefix) && module.exports.includes(name.slice(prefix.length)))})
  }
  for (const name of Object.keys(own)) resolve(name)
  return {module, types, wires}
}

/** Whether type `name` is `target` or extends it, directly or through other types. */
export function isA(schema, name, target, seen = new Set()) {
  if (name === target) return true
  if (seen.has(name)) return false
  seen.add(name)
  return (schema.types[name]?.extends ?? []).some(parent => isA(schema, parent, target, seen))
}

/**
 * Check a circuit (text, or wires as parseWires gives them) against a schema (loadSchema). Findings, in the order
 * of the wires and of their keys: [{code, wire, key, value}] with code one of
 *   not-a-circuit, empty-circuit, duplicate-id,
 *   wrong-namespace (the type's prefix is not the module name), unknown-type (not an exported type of the module),
 *   unknown-key (on a closed type), repeated-key (a key without many=true written twice), key-order (options.order),
 *   unknown-value (not one of the enum values, or not one of options.atoms(key)), wrong-value-kind,
 *   missing-wire, refers-to-itself, wrong-wire-type (a reference to a wire whose type is not one of type=),
 *   missing-key (a present=true key absent from the wire).
 * With options.complete (complete wires, docs/reference/namespaces.md, "Complete wires"), also:
 *   missing-content (a wire of a type with content= keys that holds none of them: a fragment),
 *   missing-argument (key: an argument that options.needs says the wire's head word needs and no slot of the wire fills).
 * Options, for the layer checkers built on this one:
 *   unknownKey(key)          the code for an undeclared key (default 'unknown-key')
 *   order                    report keys written out of the schema's key order
 *   atoms(key)               the atoms a key accepts, or null for any atom
 *   value(wire, key, raw, slot, push)   called for every value of an accepted kind, after the generic checks
 *   wire(wire, context, push)           called after the keys of every wire of a known type
 *   complete                 also report missing-content and missing-argument (off by default)
 *   needs(wire, context)     the arguments the wire's head word needs: a list of names (subject, object, ...) or []; the
 *                            layer reads them from its valency table (context also has head: the head word, or null)
 * push(finding) adds a finding; context is {byId, seen, referrers, type} (seen: key -> count on this wire; referrers:
 * id -> [[wire, key]] of the wires that refer to it).
 */
export function checkCircuit(circuit, schema, options = {}) {
  const findings = [], push = finding => findings.push(finding)
  let wires = circuit
  if (typeof circuit === 'string') {
    try { wires = parseWires(circuit) } catch (error) { return [{code: 'not-a-circuit', message: error.message}] }
  }
  if (!wires.length) return [{code: 'empty-circuit'}]
  const byId = new Map()
  for (const wire of wires) {
    if (byId.has(wire.id)) push({code: 'duplicate-id', wire: wire.id})
    byId.set(wire.id, wire)
  }
  const prefix = schema.module?.name
  const referrers = new Map()
  for (const wire of wires) for (const [key, raw] of wire.slots) if (raw.startsWith('$')) {
    const list = referrers.get(raw.slice(1)) ?? referrers.set(raw.slice(1), []).get(raw.slice(1))
    list.push([wire, key])
  }
  for (const wire of wires) {
    const type = schema.types[wire.type]
    if (prefix && namespaceOf(wire.type) !== prefix) { push({code: 'wrong-namespace', wire: wire.id, value: wire.type}); continue }
    if (!type?.exported) { push({code: 'unknown-type', wire: wire.id, value: wire.type}); continue }
    const seen = new Map()
    let last = -1
    for (const [key, raw] of wire.slots) {
      const slot = type.slots[key]
      if (!slot) { if (type.closed) push({code: options.unknownKey?.(key) ?? 'unknown-key', wire: wire.id, key}); continue }
      seen.set(key, (seen.get(key) ?? 0) + 1)
      if (seen.get(key) > 1 && !slot.many) push({code: 'repeated-key', wire: wire.id, key})
      if (options.order) {
        const position = type.order.indexOf(key)
        if (position < last) push({code: 'key-order', wire: wire.id, key})
        last = Math.max(last, position)
      }
      if (slot.options.length) {
        if (!slot.options.includes(raw)) push({code: 'unknown-value', wire: wire.id, key, value: raw})
        continue
      }
      const kind = valueKind(raw)
      if (!slot.kinds.includes(kind)) { push({code: 'wrong-value-kind', wire: wire.id, key, value: raw}); continue }
      if (kind === 'atom') {
        const atoms = options.atoms?.(key)
        if (atoms && !atoms.includes(raw)) push({code: 'unknown-value', wire: wire.id, key, value: raw})
      }
      if (kind === 'ref') {
        const target = byId.get(raw.slice(1))
        if (!target) push({code: 'missing-wire', wire: wire.id, key, value: raw})
        else if (target === wire) push({code: 'refers-to-itself', wire: wire.id, key})
        else if (!slot.targets.some(name => isA(schema, target.type, name))) push({code: 'wrong-wire-type', wire: wire.id, key, value: raw})
      }
      options.value?.(wire, key, raw, slot, push)
    }
    for (const key of type.order) if (type.slots[key].present && !seen.has(key)) push({code: 'missing-key', wire: wire.id, key})
    if (options.complete) {
      if (type.content.length && !type.content.some(key => seen.has(key))) push({code: 'missing-content', wire: wire.id})
      const headKey = type.order.find(key => type.slots[key].head && seen.has(key))
      const headRaw = headKey && wire.slots.find(([k]) => k === headKey)[1]
      const head = headRaw && valueKind(headRaw) === 'string' ? JSON.parse(headRaw) : null
      for (const argument of options.needs?.(wire, {byId, seen, referrers, type, head}) ?? []) {
        if (![...seen.keys()].some(key => type.slots[key].arguments.includes(argument))) push({code: 'missing-argument', wire: wire.id, key: argument})
      }
    }
    options.wire?.(wire, {byId, seen, referrers, type}, push)
  }
  return findings
}

let coreSchema
/** The schema of schemas (schemas/core/schema.sop), loaded once. */
export const core = () => (coreSchema ??= loadSchema(CORE_TEXT))

const NAME = /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/u, KEY = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u

/**
 * Check a schema text against the schema of schemas and the naming and namespace rules written at the top of
 * schemas/core/schema.sop. [] when the schema is sound; otherwise findings as checkCircuit gives them, and
 * module-count, module-id, bad-name, wrong-id, unknown-of, unknown-extends, unknown-target, unknown-export, unknown-content,
 * duplicate-key, ref-without-type, type-without-ref, kind-and-enum, no-kind.
 */
export function checkSchema(text) {
  const findings = checkCircuit(text, core())
  if (findings.some(f => f.code === 'not-a-circuit' || f.code === 'empty-circuit')) return findings
  const schema = loadSchema(text), wires = schema.wires, push = finding => findings.push(finding)
  const all = (wire, key) => wire.slots.filter(([k]) => k === key).map(([, raw]) => raw)
  const modules = wires.filter(wire => wire.type === 'core.module')
  if (modules.length !== 1) { push({code: 'module-count', value: modules.length}); return findings }
  const {name} = schema.module, prefix = name + '.'
  if (!NAME.test(name ?? '')) push({code: 'bad-name', wire: modules[0].id, key: 'name', value: name})
  if (modules[0].id !== name) push({code: 'module-id', wire: modules[0].id, value: name})
  const declared = new Set(wires.filter(w => w.type === 'core.type').map(w => all(w, 'of')[0]))
  const inModule = type => type.startsWith(prefix) && NAME.test(type.slice(prefix.length))
  for (const wire of wires) {
    if (wire.type === 'core.type') {
      const [of] = all(wire, 'of')
      if (!inModule(of)) push({code: 'bad-name', wire: wire.id, key: 'of', value: of})
      if (wire.id !== of) push({code: 'wrong-id', wire: wire.id, value: of})
      for (const parent of all(wire, 'extends')) if (!declared.has(parent)) push({code: 'unknown-extends', wire: wire.id, key: 'extends', value: parent})
    }
    if (wire.type === 'core.slot') {
      const [of] = all(wire, 'of'), [key] = all(wire, 'key'), kinds = all(wire, 'kind'), targets = all(wire, 'type')
      if (!declared.has(of)) push({code: 'unknown-of', wire: wire.id, key: 'of', value: of})
      if (!KEY.test(key ?? '')) push({code: 'bad-name', wire: wire.id, key: 'key', value: key})
      if (wire.id !== `${of}.${key}`) push({code: 'wrong-id', wire: wire.id, value: `${of}.${key}`})
      for (const target of targets) if (!declared.has(target)) push({code: 'unknown-target', wire: wire.id, key: 'type', value: target})
      if (kinds.includes('ref') && !targets.length) push({code: 'ref-without-type', wire: wire.id})
      if (targets.length && !kinds.includes('ref')) push({code: 'type-without-ref', wire: wire.id})
      if (kinds.length && all(wire, 'enum').length) push({code: 'kind-and-enum', wire: wire.id})
      if (!kinds.length && !all(wire, 'enum').length) push({code: 'no-kind', wire: wire.id})
    }
  }
  for (const wire of wires.filter(w => w.type === 'core.type')) {
    const [of] = all(wire, 'of'), keys = schema.types[of]?.order ?? []
    for (const key of all(wire, 'content')) if (!keys.includes(key)) push({code: 'unknown-content', wire: wire.id, key: 'content', value: key})
  }
  for (const exported of schema.module.exports) if (!declared.has(prefix + exported)) push({code: 'unknown-export', wire: modules[0].id, key: 'exports', value: exported})
  // A key is declared once per type, counting the keys it gets through extends.
  const ownKeys = new Map()
  for (const wire of wires.filter(w => w.type === 'core.slot')) {
    const [of] = all(wire, 'of'), [key] = all(wire, 'key')
    const keys = ownKeys.get(of) ?? ownKeys.set(of, []).get(of)
    if (keys.includes(key)) push({code: 'duplicate-key', wire: wire.id, key})
    keys.push(key)
  }
  const inherited = (type, seen = new Set()) => seen.has(type) ? [] : (seen.add(type), (schema.types[type]?.extends ?? []).flatMap(parent => [...(ownKeys.get(parent) ?? []), ...inherited(parent, seen)]))
  for (const [type, keys] of ownKeys) {
    const from = new Set(inherited(type))
    for (const key of keys) if (from.has(key)) push({code: 'duplicate-key', wire: `${type}.${key}`, key})
  }
  return findings
}
