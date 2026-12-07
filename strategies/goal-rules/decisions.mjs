// The decision points of the rules baseline and the shared model of what pass 1 builds.
//
// decide(): the one function where a choice among several possibilities is made. It receives the candidates (each
// with a label and, when the rules have one, a weight) and returns the chosen candidate; it logs the kind of decision,
// the number of candidates, the labels and the choice in memory.decisions. Kinds of decision:
//   linking-role       the role of a linking word whose role the tables leave open (the chosen "role" may be the
//                      linking word itself, kept as a key: undecided);
//   reference          which earlier thing a pronoun means (none: a query for an undecided reference);
//   definite           which earlier thing "the X" / "this X" takes up (none: a thing of its own);
//   one-anaphora       which earlier thing "the last one" copies;
//   attachment-target  which phrase of the instruction names an attachment ("the following text", "this code");
//   fragment           which earlier goal a fragment continues ("And in Paris?");
//   bearing            which earlier statements bear on a request (`given`);
//   expressive-topic   which earlier goal an expressive is about.
// A trained scorer replaces the weight of the candidates later; the candidates themselves come from the tables.

let nextId = 1
/** A node: one wire to be: an action or state (event), a described thing (thing), or an attachment.
 * slots: [[key, value]] with value {word}, {num}, {atom} or {node}. */
export function node(kind, fields = {}) {
  return {uid: nextId++, kind, concept: null, names: [], slots: [], ...fields}
}
export const put = (n, key, value) => { if (value !== undefined && value !== null) n.slots.push([key, value]); return n }
export const has = (n, key) => n.slots.some(([k]) => k === key)
export const get = (n, key) => n.slots.find(([k]) => k === key)?.[1]
export const drop = (n, key) => { n.slots = n.slots.filter(([k]) => k !== key) }
/** Follow the binding of a placeholder (a pronoun or a phrase that pass 2 bound to an earlier thing). */
export function resolved(value) {
  let v = value, guard = 0
  while (v?.node?.target && guard++ < 20) v = v.node.target
  return v
}

/**
 * Choose among candidates [{label, weight?, value}] by the rule given: 'heaviest' (ties: the latest, that is the
 * last in the list), 'latest', 'first'. Logs the decision. Returns the chosen candidate or null when there is none.
 */
export function decide(memory, kind, candidates, {rule = 'heaviest', chosen: forced, part, word} = {}) {
  let choice = null
  if (forced !== undefined) choice = forced
  else if (candidates.length) {
    if (rule === 'latest') choice = candidates.at(-1)
    else if (rule === 'first') choice = candidates[0]
    else choice = candidates.reduce((best, c) => (c.weight ?? 0) >= (best.weight ?? 0) ? c : best, candidates[0])
  }
  memory.decisions.push({kind, count: candidates.length, labels: candidates.slice(-8).map(c => c.label),
    chosen: choice?.label ?? null, part: part?.index ?? null,
    // for measurement only: the word deciding (a pronoun, "the X") and the part (piece) the chosen thing was said in
    ...(word ? {word} : {}), at: choice?.value?.part ?? choice?.value?.node?.part ?? null})
  return choice
}

/** Count something the rules met (a measure reads memory.stats). */
export const count = (memory, name, by = 1) => { memory.stats[name] = (memory.stats[name] ?? 0) + by }
