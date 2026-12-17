// Program checks of the external-fails suite (no LLM). Each case lists the key facts its reviewed meaning ('expected',
// 'finding', proposed goals) asks for; an encoding other than the proposed one passes when it keeps those facts.
// A check is [kind, ...args]; evaluate(checks, sops) -> [{check, ok, why}].
import {checkForm, parseGoalCircuit} from '../../../../lib/semantic-goal.mjs'

const lc = s => String(s).toLowerCase()
function parseAll(sops) {
  const goals = []
  for (const sop of sops) { try { const wires = parseGoalCircuit(sop); if (wires.length) goals.push({sop, wires, byId: new Map(wires.map(w => [w.id, w]))}) } catch { goals.push({sop, wires: [], byId: new Map(), bad: true}) } }
  return goals
}
const value = raw => raw.startsWith('"') ? {word: JSON.parse(raw)} : raw.startsWith('$') ? {ref: raw.slice(1)} : /^-?\d+(\.\d+)?$/u.test(raw) ? {number: Number(raw)} : {atom: raw}
const allWires = goals => goals.flatMap(g => g.wires.map(w => ({w, g})))
const wordsOf = w => w.slots.filter(([k, raw]) => (k === 'concept' || k === 'name') && raw.startsWith('"')).map(([, raw]) => lc(JSON.parse(raw)))
const wiresWith = (goals, word) => allWires(goals).filter(({w}) => word === '*' || wordsOf(w).includes(lc(word)))
// any value of any slot that is this word (a thing named by one word is written as that word, without a wire)
const saysWord = (goals, word) => wiresWith(goals, word).length > 0 || allWires(goals).some(({w}) => w.slots.some(([, raw]) => raw.startsWith('"') && lc(JSON.parse(raw)) === lc(word)))
// the value of a slot as words: a plain word, a number, an atom, or the words of the wire it points to
function slotWords(g, raw) {
  const v = value(raw)
  if (v.ref) { const t = g.byId.get(v.ref); return t ? [...wordsOf(t), ...t.slots.filter(([k]) => k === 'quantity').map(([, r]) => 'quantity:' + r)] : [] }
  return [lc(v.word ?? v.number ?? v.atom)]
}
// operands of a wire: its theme values in order (numbers, or wires that hold one number as concept or name)
function operands(g, w) {
  return w.slots.filter(([k]) => k === 'theme').map(([, raw]) => { const v = value(raw); if (v.number !== undefined) return v.number; if (v.word !== undefined && /^-?\d+(\.\d+)?$/u.test(v.word)) return Number(v.word); if (v.ref) { const t = g.byId.get(v.ref); const n = t && wordsOf(t).find(x => /^-?\d+(\.\d+)?$/u.test(x)); return n !== undefined ? Number(n) : null } return null }).filter(x => x !== null)
}

const askedIn = (goals, from, keys) => (from === '*' ? allWires(goals) : wiresWith(goals, from)).some(({w, g}) => w.slots.some(([k, raw]) =>
  keys.split('|').includes(k) && (raw === 'asked' || raw.startsWith('$') && !!g.byId.get(raw.slice(1))?.slots.some(([a, r]) => a === 'identity' && r === 'asked'))))

const KINDS = {
  // every goal is a well-formed circuit: no wrong value kind, dangling or back reference, empty wire, ...
  valid: goals => { const bad = goals.flatMap(g => g.bad ? [{code: 'not-a-circuit'}] : checkForm(g.sop)); return [goals.length > 0 && !bad.length, bad.map(f => f.code + (f.wire ? '@' + f.wire : '') + (f.key ? '.' + f.key : '')).join(' ') || (goals.length ? '' : 'no goal')] },
  // at least one goal (the reader established a goal at all)
  some: goals => [goals.length > 0, `${goals.length} goals`],
  // the number of goals (one question is not split, nothing added)
  goals: (goals, n) => [goals.length === n, `${goals.length} goals`],
  // the type of every goal is one of these (a question stays a question)
  type: (goals, ...kinds) => { const t = goals.map(g => g.wires[0]?.type.replace('semantic-goal.', '')); return [t.length > 0 && t.every(x => kinds.includes(x)), t.join(',')] },
  // a wire with one of these words as concept or name exists
  word: (goals, ...words) => [words.some(x => saysWord(goals, x)), words.join('|')],
  // no wire holds this word as concept or name
  noWord: (goals, word) => [!saysWord(goals, word), word],
  // an operation: a wire with one of the concepts whose themes are the operands, in order
  operation: (goals, concepts, ops) => { const hits = concepts.flatMap(c => wiresWith(goals, c)); const got = hits.map(({w, g}) => operands(g, w)); return [got.some(o => o.join(',') === ops.join(',')), hits.length ? `operands ${JSON.stringify(got)}` : `no ${concepts.join('|')} wire`] },
  // some wire with word `from` has `key` holding `to` (a word, a number, an atom, or a wire with that word); key '*' = any role
  link: (goals, from, key, to) => { const ok = wiresWith(goals, from).some(({w, g}) => w.slots.some(([k, raw]) => (key === '*' ? !['concept', 'name', 'property', 'tense', 'polarity', 'quantity', 'inferred'].includes(k) : k === key) && slotWords(g, raw).includes(lc(to)))); return [ok, `${from} ${key} ${to}`] },
  // the asked noun keeps its wire (owner, 2026-12-11, form.md case 31): a wire with word `from` has `key` holding a wire
  // with concept `noun` and identity=asked; noun '' = the bare atom `asked` (the noun names the role itself)
  askedWire: (goals, from, key, noun) => { const ok = wiresWith(goals, from).some(({w, g}) => w.slots.some(([k, raw]) => k === key && (noun === '' ? raw === 'asked' : raw.startsWith('$') && g.wires.some(x => x.id === raw.slice(1) && x.slots.some(([a, r]) => a === 'concept' && r === JSON.stringify(noun)) && x.slots.some(([a, r]) => a === 'identity' && r === 'asked'))))); return [ok, `${from} ${key} asked ${noun}`] },
  // no wire with word `from` (or any wire, from='*') has `key` holding `to`
  noLink: (goals, from, key, to) => { const ws = from === '*' ? allWires(goals) : wiresWith(goals, from); const bad = ws.filter(({w, g}) => w.slots.some(([k, raw]) => (key === '*' || k === key) && slotWords(g, raw).includes(lc(to)))); return [!bad.length, `${from} ${key} ${to}`] },
  // some wire with word `from` holds the key
  hasKey: (goals, from, key) => [wiresWith(goals, from).some(({w}) => w.slots.some(([k]) => k === key)), `${from} has ${key}`],
  // the atom `asked` stands somewhere (the question keeps its answer slot)
  asked: goals => [allWires(goals).some(({w}) => w.slots.some(([, raw]) => raw === 'asked')), 'asked'],
  // the role is asked on a wire with word `from` ('*' any wire): the atom `asked`, or a wire with identity=asked; keys
  // may be alternatives 'cause|purpose' (goal-to-tool ellipsis panel: a bare "When?" asks the new role only)
  askedKey: (goals, from, keys) => [askedIn(goals, from, keys), `${from} ${keys} asked`],
  // no wire with word `from` ('*' any wire) keeps this role asked (the role asked by the earlier question is not carried)
  notAskedKey: (goals, from, keys) => [!askedIn(goals, from, keys), `${from} ${keys} not asked`],
  // the goal's head word (the first wire's concept) is one of these
  root: (goals, ...words) => { const r = goals.map(g => wordsOf(g.wires[0] ?? {slots: []})[0]); return [r.some(x => words.includes(x)), r.join(',')] },
}

export function evaluate(checks, sops) {
  const goals = parseAll(sops)
  return checks.map(check => { const [kind, ...args] = check; const [ok, why] = KINDS[kind](goals, ...args); return {check: check.join(' '), ok, why} })
}

const Q = ['type', 'query', 'task']
const OP = (c, a, b) => ['operation', c, [a, b]]
const MEAN = ['mean', 'average']
// classes: operator (arithmetic operator and ordered operands), operands (an aggregate's inputs), singular (lemma and
// number of a noun), question (a question read as a statement, or a question with no answer slot), split (one thing or
// one question cut in two), invalid (an invalid circuit), context (a value taken wrongly from the context, or a
// relation to the context lost), scope (a time or place scope lost)
export const CHECKS = {
  'coqa-zen-school': {classes: ['context'], checks: [['valid'], Q, ['word', 'school'], ['link', 'school', '*', 'zen']]},
  'operator-arithmetic-coordination-brainvss': {classes: ['operator'], checks: [['valid'], Q, OP(['add'], 12, 37)]},
  'operator-arithmetic-relation-brainvss': {classes: ['operator'], checks: [['valid'], Q, OP(['subtract'], 92, 13)]},
  'operator-arithmetic-noun-brainvss': {classes: ['operator'], checks: [['valid'], Q, OP(['multiply'], 22, 7)]},
  'operator-operator-collision-brainvss': {classes: ['operator'], checks: [['valid'], Q, OP(['subtract'], 22, 7)]},
  'operator-arithmetic-coordination-rvss': {classes: ['operator'], checks: [['valid'], Q, OP(['add'], 12, 37)]},
  'operator-arithmetic-relation-rvss': {classes: ['operator'], checks: [['valid'], Q, OP(['subtract'], 92, 13)]},
  'operator-arithmetic-noun-rvss': {classes: ['operator'], checks: [['valid'], Q, OP(['multiply'], 22, 7)]},
  'operator-operator-collision-rvss': {classes: ['operator'], checks: [['valid'], Q, OP(['subtract'], 22, 7)]},
  'convarith-turn1-brainvss': {classes: ['operator'], checks: [['valid'], Q, OP(['add'], 1, 1)]},
  'convarith-turn2-brainvss': {classes: ['operator', 'context'], checks: [['valid'], Q, OP(['add'], 1, 2), ['noLink', '*', 'possessor', '1']]},
  'convarith-turn1-rvss': {classes: ['operator'], checks: [['valid'], Q, OP(['add'], 1, 1)]},
  'convarith-turn2-rvss': {classes: ['operator', 'context'], checks: [['valid'], Q, OP(['add'], 1, 2), ['noLink', '*', 'possessor', '1']]},
  'atlas-rvss': {classes: ['singular'], checks: [['valid'], Q, ['word', 'atlas'], ['noWord', 'atla'], ['noLink', 'atlas', 'quantity', 'several']]},
  'atlas-brainvss': {classes: ['singular'], checks: [['valid'], Q, ['word', 'atlas'], ['noWord', 'atla'], ['noLink', 'atlas', 'quantity', 'several']]},
  'dialogue-workspace-inspection-3-rvss': {classes: ['scope'], checks: [['valid'], Q, ['noLink', '*', 'manner', 'far'], ['hasKey', 'list', 'time']]},
  'dialogue-calculations-and-context-1-rvss': {classes: ['operands'], checks: [['valid'], Q, ['operation', MEAN, [7, 11, 24]], ['noLink', '*', 'possessor', '7']]},
  'dialogue-workspace-inspection-3-brainvss': {classes: ['scope'], checks: [['valid'], Q, ['noLink', '*', 'manner', 'far'], ['hasKey', 'list', 'time']]},
  'dialogue-calculations-and-context-1-brainvss': {classes: ['operands'], checks: [['valid'], Q, ['operation', MEAN, [7, 11, 24]], ['noLink', '*', 'possessor', '7']]},
  'dialogue-correct-workspace-scope-2-rvss': {classes: ['scope', 'context'], checks: [['valid'], Q, ['word', 'chat'], ['noWord', 'garden'], ['link', 'list', 'manner', 'instead']]},
  'dialogue-correct-workspace-scope-2-brainvss': {classes: ['scope', 'context'], checks: [['valid'], Q, ['word', 'chat'], ['noWord', 'garden'], ['link', 'list', 'manner', 'instead']]},
  'acceptance-v2-numeric-replacement-chain-1-rvss': {classes: ['operands'], checks: [['valid'], Q, ['operation', MEAN, [3, 15, 24]], ['noLink', '*', 'possessor', '3']]},
  'acceptance-v2-stale-antecedent-1-rvss': {classes: ['operands'], checks: [['valid'], Q, ['operation', MEAN, [6, 17, 28]], ['noWord', 'Average']]},
  'acceptance-v2-numeric-replacement-chain-1-brainvss': {classes: ['operands'], checks: [['valid'], Q, ['operation', MEAN, [3, 15, 24]], ['noLink', '*', 'possessor', '3']]},
  'acceptance-v2-stale-antecedent-1-brainvss': {classes: ['operands'], checks: [['valid'], Q, ['operation', MEAN, [6, 17, 28]], ['noWord', 'Average']]},
  'confirmed-source-anthem-brainvss': {classes: ['question'], checks: [['valid'], Q, ['link', 'write', 'agent', 'asked'], ['word', 'anthem']]},
  'encyclopedia-0-brainvss': {classes: ['question'], checks: [['valid'], Q, ['link', 'paint', 'agent', 'asked']]},
  'encyclopedia-1-brainvss': {classes: ['split'], checks: [['valid'], Q, ['link', 'write', 'agent', 'asked'], ['noLink', 'write', 'theme', 'pride']]},
  'passage-0-brainvss': {classes: ['question', 'split'], checks: [['valid'], Q, ['goals', 1], ['word', 'acknowledge'], ['word', 'apologize'], ['asked']]},
  'passage-1-brainvss': {classes: ['split'], checks: [['valid'], Q, ['goals', 1], ['word', 'reason'], ['word', 'justification']]},
  'passage-3-brainvss': {classes: ['question'], checks: [['valid'], Q, ['root', 'contribute'], ['word', 'look']]},
  'passage-5-brainvss': {classes: ['question'], checks: [['valid'], Q, ['word', 'defect'], ['askedWire', 'defect', 'destination', 'country']]},
  'nq-364': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-798': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-850': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-1001': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-1408': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-1550': {classes: ['invalid', 'question'], checks: [['valid'], Q, ['asked']]},
  'nq-1782': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-1821': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-1884': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-2213': {classes: ['invalid'], checks: [['valid'], Q, ['link', 'come', 'source', 'asked']]},
  'nq-2694': {classes: ['invalid'], checks: [['valid'], Q]},
  'nq-2729': {classes: ['invalid', 'context'], checks: [['valid'], Q, ['noLink', '*', '*', 'user']]},
  'nq-3267': {classes: ['invalid'], checks: [['valid'], Q]},
  // the seven NQ requests with no goal in nlu-demo (nq-runtime-readings.json, category no_semantic_goal): open cases
  'nq-358': {classes: ['nogoal'], checks: [['some'], ['valid'], Q]},
  'nq-424': {classes: ['nogoal'], checks: [['some'], ['valid'], Q, ['asked']]},
  'nq-936': {classes: ['nogoal'], checks: [['some'], ['valid']]},
  'nq-2839': {classes: ['nogoal'], checks: [['some'], ['valid'], Q, ['asked']]},
  'nq-3188': {classes: ['nogoal'], checks: [['some'], ['valid'], Q]},
  'nq-3489': {classes: ['nogoal'], checks: [['some'], ['valid']]},
  'nq-3490': {classes: ['nogoal'], checks: [['some'], ['valid']]},
  'nq-562': {classes: ['question'], checks: [['valid'], Q, ['askedWire', 'team', 'possessor', 'country']]},
  'nq-2725': {classes: ['question'], checks: [['valid'], Q, ['askedWire', 'fix', 'destination', 'molecule']]},
  'nq-2866': {classes: ['question', 'context'], checks: [['valid'], Q, ['noLink', '*', 'possessor', 'user']]},
  // 2026-12-11. New classes: asked (a "what"/"which" noun in a role is the asked value of that role, not a literal),
  // reference (which earlier thing a pronoun or "that" points to; the reference-scorer work), temporal (a follow-up
  // question about order keeps the earlier statement with its before/after edge), connective (if, unless, because,
  // although), title (a name kept whole), relative (who does what in a relative or time clause).
  // fails/convquestions-role-loss.json
  'convq-7072-t3': {classes: ['asked'], checks: [['valid'], Q, ['askedWire', 'publish', 'time', 'year']]},
  'convq-7707-t3': {classes: ['asked', 'reference'], checks: [['valid'], Q, ['askedWire', 'operate', 'source', 'country'], ['link', 'operate', 'agent', 'fifa']]},
  'convq-7930-t3': {classes: ['reference'], checks: [['valid'], Q, ['link', 'be', 'source', 'asked'], ['noLink', 'be', 'agent', 'simpsons']]},
  // fails/inherited-scope-and-tentative-source.json
  ...Object.fromEntries(['rvss', 'brainvss'].flatMap(r => [
    [`tentative-164390-${r}`, {classes: ['reference', 'scope'], checks: [['valid'], Q, ['link', 'bear', 'time', 'asked'], ['link', 'bear', 'theme', 'hurt'], ['noLink', '*', 'location', 'school'], ['noLink', '*', 'property', 'possible']]}],
    [`tentative-239672-${r}`, {classes: ['reference', 'scope'], checks: [['valid'], Q, ['link', 'bear', 'time', 'asked'], ['link', 'bear', 'theme', 'lucius'], ['noLink', '*', 'location', 'school'], ['noLink', '*', 'property', 'possible']]}],
    // fails/discourse-reference-and-scope.json: the failing dialogues
    [`discourse-event-${r}`, {classes: ['reference'], checks: [['valid'], Q, ['asked'], ['noWord', 'reply'], ['word', 'collapse']]}],
    [`discourse-answer-ref-${r}`, {classes: ['reference'], checks: [['valid'], Q, ['link', 'return', 'agent', 'max'], ['link', 'return', 'theme', 'compass'], ['noLink', 'return', 'agent', 'nora']]}],
    [`discourse-latter-item-${r}`, {classes: ['reference'], checks: [['valid'], Q, ['link', 'return', 'theme', 'compass'], ['noLink', 'return', 'theme', 'latter'], ['noLink', 'return', 'agent', 'mira']]}],
    [`discourse-former-item-${r}`, {classes: ['reference'], checks: [['valid'], Q, ['link', 'return', 'theme', 'map'], ['noLink', 'return', 'theme', 'former'], ['noLink', 'return', 'agent', 'mira']]}],
    [`discourse-ambiguous-${r}`, {classes: ['reference'], checks: [['valid'], Q, ['link', 'go', 'location', 'asked'], ['noLink', 'go', 'agent', 'mira']]}],
    [`discourse-before-${r}`, {classes: ['temporal'], checks: [['valid'], Q, ['link', '*', 'given', 'ring'], ['link', 'open', 'relation', 'before']]}],
    [`discourse-after-${r}`, {classes: ['temporal'], checks: [['valid'], Q, ['link', '*', 'given', 'ring'], ['link', 'open', 'relation', 'after']]}],
    // the controls: right in nlu-demo, must stay right
    [`discourse-control-pair-${r}`, {classes: ['control', 'reference'], checks: [['valid'], Q, ['link', 'take', 'agent', 'mira'], ['link', 'take', 'agent', 'theo'], ['link', 'take', 'theme', 'tent'], ['link', 'take', 'location', 'asked']]}],
    [`discourse-control-role-${r}`, {classes: ['control', 'reference'], checks: [['valid'], Q, ['link', 'deliver', 'agent', 'mira'], ['link', 'deliver', 'agent', 'theo'], ['link', 'deliver', 'theme', 'parcel'], ['link', 'deliver', 'time', 'asked']]}],
    [`discourse-control-possessor-${r}`, {classes: ['control', 'reference'], checks: [['valid'], Q, ['link', 'bicycle', 'possessor', 'mira'], ['link', 'bicycle', 'property', 'color']]}],
    [`discourse-control-if-${r}`, {classes: ['control', 'connective'], checks: [['valid'], Q, ['link', 'close', 'condition', 'ring'], ['noLink', 'ring', 'polarity', 'negative']]}],
    [`discourse-control-unless-${r}`, {classes: ['control', 'connective'], checks: [['valid'], Q, ['link', 'close', 'condition', 'ring'], ['link', 'ring', 'polarity', 'negative']]}],
    [`discourse-control-because-${r}`, {classes: ['control', 'connective'], checks: [['valid'], Q, ['link', 'stop', 'cause', 'fail']]}],
    [`discourse-control-contrast-${r}`, {classes: ['control', 'connective'], checks: [['valid'], Q, ['link', 'leave', 'concession', 'close']]}],
    // fails/proper-name-numeral-loss.json
    [`popqa-name-numeral-${r}`, {classes: ['title'], checks: [['valid'], Q, ['link', 'mother', 'possessor', 'i'], ['noLink', '*', 'possessor', 'user'], ['noLink', '*', 'property', 'user']]}],
  ])),
  // fails/mintaka-role-and-title-loss.json (rVSS)
  'mintaka-005ecb8d': {classes: ['title', 'asked'], checks: [['valid'], Q, ['link', 'choice', 'quantity', 'asked'], ['noWord', 'person']]},
  'mintaka-0501b70a': {classes: ['title'], checks: [['valid'], Q, ['noLink', '*', 'agent', 'user'], ['noWord', 'want']]},
  'mintaka-113d3038': {classes: ['relative'], checks: [['valid'], Q, ['link', 'execute', 'theme', 'king'], ['noLink', 'execute', 'theme', 'france']]},
  'mintaka-61bfab8c': {classes: ['relative'], checks: [['valid'], Q, ['link', 'die', 'agent', 'president'], ['noLink', 'die', 'agent', 'states']]},
  'mintaka-c34aac93': {classes: ['relative'], checks: [['valid'], Q, ['root', 'bear'], ['link', 'bear', 'time', 'asked'], ['link', 'write', 'theme', 'potter'], ['noWord', 'born']]},
  // fails/mintaka-reference-exception.json: the pronoun binder threw (a crash gives no goal)
  'mintaka-7ffb3a16': {classes: ['reference', 'nogoal'], checks: [['some'], ['valid'], Q, ['word', 'general'], ['noLink', '*', '*', 'user']]},
  'mintaka-d653484b': {classes: ['relative'], checks: [['valid'], Q, ['noLink', 'found', 'agent', 'kobe'], ['noLink', 'be', 'agent', 'kobe']]},
}

// Syntax checks of the reported cases (syntax-checks.mjs; fail-proposal/syntax.md): the operator between the numbers.
const OPS = {'arithmetic-coordination': ['12', '37', 'plus'], 'arithmetic-relation': ['92', '13', 'minus'], 'arithmetic-noun': ['22', '7', 'times'], 'operator-collision': ['22', '7', 'minus']}
export const SYNTAX = Object.fromEntries(Object.entries(OPS).flatMap(([id, args]) => ['brainvss', 'rvss'].map(r => [`operator-${id}-${r}`, [['opLink', ...args]]])))
SYNTAX['encyclopedia-1-brainvss'] = [['nameSpan', ['Pride', 'and', 'Prejudice']]]
SYNTAX['confirmed-source-anthem-brainvss'] = [['wh', 'who', 'wrote']]
