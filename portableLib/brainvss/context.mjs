export const TYPES = ['nominal', 'relation', 'coordination', 'clause', 'M']
export const KEYS = ['head', 'dependent', 'marker', 'negation', 'conjunction', 'verb', 'auxiliary', 'modifier', 'discourse',
  'rel', 'to', 'conjunct', 'subject', 'complement', 'ellipsis', 'top', 'aside']
export const KI = Object.fromEntries(KEYS.map((key, index) => [key, index]))
export const OPEN_TYPES = ['none', 'nominal', 'relation', 'clause', 'coordination']
export const FORMS = ['none', 'ambiguous', 'imperative', 'declarative', 'interrogative', 'fragment', 'nonfinite']
export const DOM = {
  nominal: ['head', 'dependent', 'rel'],
  relation: ['marker', 'negation', 'to'],
  coordination: ['conjunction', 'conjunct', 'rel'],
  clause: ['verb', 'auxiliary', 'negation', 'modifier', 'discourse', 'subject', 'complement', 'rel', 'ellipsis', 'conjunct', 'to'],
  M: ['top']
}
const REF_TYPES = {
  subject: ['nominal', 'coordination'], complement: ['nominal', 'coordination'], to: ['clause', 'nominal', 'coordination'],
  conjunct: ['clause', 'nominal', 'relation'], ellipsis: ['clause'], rel: ['relation', 'coordination'], top: TYPES.slice(0, 4)
}
export const POINT_KEYS = ['ellipsis', 'conjunct', 'subject', 'to']
export const SINGLE_REFS = new Set(['subject', 'ellipsis', 'to'])

export function subtreeStart(state, h) {
  const value = state.node(h)
  return Math.min(1e9, ...value.words.map(([position]) => position), ...value.children.map(child => subtreeStart(state, child)))
}

export function structuralMembers(state, h) {
  const value = state.node(h)
  return [...value.words.map(([p, key]) => [p, 0, KI[key], p]),
    ...value.children.map(child => [subtreeStart(state, child), 1, KI[state.node(child).key], child])]
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
}

export function holderCode(state, h) {
  const value = state.node(h)
  let last = Math.max(-1, ...value.words.map(([position]) => position))
  let type = last === -1 ? 5 : 4
  for (const child of value.children) {
    const item = state.node(child)
    const position = Math.min(Infinity, ...item.words.map(([p]) => p))
    if (position >= last && position !== Infinity) {
      last = position
      type = TYPES.indexOf(item.t)
    }
  }
  return TYPES.indexOf(value.t) * 6 + type
}

export function filledRefs(state, h) {
  return state.node(h).children.map(child => state.node(child).key)
}

export function conjunctOK(state, h, candidate) {
  const value = state.node(h)
  if (value.t !== 'coordination') return true
  const first = value.children.find(child => state.node(child).key === 'conjunct') ?? value.refs.find(([key]) => key === 'conjunct')?.[1]
  return first === undefined || state.node(first).t === state.node(candidate).t
}

export function gatherCandidates(state) {
  return state.gatherCands().filter(([, depth]) => depth === 0).map(([h]) => h)
    .sort((a, b) => subtreeStart(state, b) - subtreeStart(state, a))
}

export function reopenCandidates(state) {
  return state.closedReachable().filter(([, depth]) => depth === 0).map(([h]) => h).sort((a, b) => b - a).slice(0, 12)
}

export function pointCandidates(state, key) {
  return state.pointCands().map(([h]) => h).filter(h => {
    const value = state.node(h)
    return REF_TYPES[key].includes(value.t) && (key !== 'ellipsis' || value.words.some(([, slot]) => slot === 'verb'))
  }).sort((a, b) => b - a).slice(0, 12)
}

export function closeGate(state, openCount, parity2) {
  const {h, held} = state.top(), value = state.node(h)
  if (h === 'M' || held.length || !(value.words.length || value.children.length)) return null
  const keys = [...filledRefs(state, h), ...value.refs.map(([key]) => key)].filter(key => SINGLE_REFS.has(key))
  const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index)
  const atEnd = state.p >= state.n
  if (duplicates.length && (atEnd || value.t !== 'relation' || duplicates.some(key => key !== 'to'))) return null
  let canClose
  if (value.t === 'nominal') canClose = value.words.some(([, key]) => key === 'head')
  else if (value.t === 'relation') canClose = keys.includes('to') && filledRefs(state, h).includes('to')
  else if (value.t === 'coordination') {
    const conjuncts = value.children.map(child => state.node(child)).filter(child => child.key === 'conjunct')
    canClose = conjuncts.length >= 2 && conjuncts.every(child => child.t === conjuncts[0].t)
  } else canClose = true
  if (!atEnd) return canClose ? 'gate' : null
  if (parity2 && openCount < 3 && gatherCandidates(state).length && canClose) return 'gate'
  return 'forced'
}

export function endAsksOpen(state, openCount) {
  const {h, held} = state.top()
  return h !== 'M' || held.length > 0 || (openCount < 3 && state.M.children.length > 0)
}

export function legalOpen(state, openCount, rp, canReopen, parity2) {
  const {h, held} = state.top(), atEnd = state.p >= state.n
  let allowed = [true, true, true, true, true]
  if ((h === 'M' && !atEnd) || (atEnd && held.length)) allowed[0] = false
  if (atEnd && !held.length) {
    if (h === 'M') allowed = [allowed[0], false, false, false, allowed[4]]
    else allowed = [!parity2 && allowed[0], false, false, false, parity2]
  }
  if (!gatherCandidates(state).length) allowed[4] = false
  if (rp) allowed.push(canReopen && !atEnd)
  if (openCount >= 3) allowed.fill(false, 1)
  if (!allowed.some(Boolean)) allowed[0] = true
  return allowed
}

export function placeOK(state, h, key) {
  const words = state.node(h).words
  const last = words.findLast(([, slot]) => slot === key)
  return !last || (last[0] === state.p - 1 && words.at(-1)[0] === state.p - 1)
}

function mask(keys, predicate = () => true) {
  return KEYS.map((key, i) => keys.includes(key) && predicate(key, i))
}

const multiply = (a, b) => {
  const out = new Float32Array(a.length)
  for (let i = 0; i < a.length; i += 2) {
    out[i] = a[i] * b[i] - a[i + 1] * b[i + 1]
    out[i + 1] = a[i] * b[i + 1] + a[i + 1] * b[i]
  }
  return out
}

function origin(state, h) {
  if (h === 'M') return 0
  const first = subtreeStart(state, h)
  return first === 1e9 ? state.p : first
}

const starIds = new WeakMap()
let nextStarId = 1
function starId(star) {
  if (!starIds.has(star)) starIds.set(star, nextStarId++)
  return starIds.get(star)
}
export const membersKey = members => members.map(([position, , key, star]) => [position, key, starId(star)])

function viewKey(message, hyp, h, members) {
  if (h === null) return null
  const {state} = hyp, value = state.node(h)
  return [value.t, h === 'M' ? null : state.opener(value), origin(state, h),
    membersKey(members ?? (h !== 'M' || message.mwire ? modelMembers(message, hyp, h) : []))]
}

export function modelMembers(message, hyp, h) {
  return structuralMembers(hyp.state, h).map(([p, child, key, value]) =>
    child ? [p, child, key, hyp.kinds.get(value)[1], hyp.kinds.get(value)[2]] :
      [p, child, key, message.ksw[value], message.stepw[value]])
}

function view(message, hyp, h, position, givenMembers) {
  const {state} = hyp
  const {ones, thT, R, kap, mwire} = message
  const type = h === null ? 'M' : state.node(h).t
  const xt = h === null ? 5 : TYPES.indexOf(type)
  const members = givenMembers ?? (h !== null && (h !== 'M' || mwire) ? modelMembers(message, hyp, h) : [])
  const last = members.at(-1)
  const lastChild = members.findLast(row => row[1])
  const path = Float32Array.from(thT[Math.min(4, xt)], (phase, i) => {
    let sum = 0
    for (const row of members) sum += row[4][i]
    return phase + Math.fround(sum)
  })
  return {
    ...(message.starread && {star: message.star(members.filter(row => DOM[type].includes(KEYS[row[2]])), position, members.length)}),
    xt, ko: h === null || h === 'M' ? ones : kap[state.opener(state.node(h))],
    last: last?.[3] ?? ones, Rprev: last ? R[last[2]] : ones,
    dprev: last ? position - last[0] : 0, dpos: h === null ? 0 : position - origin(state, h), pathpre: path,
    empty: mask(h === null ? [] : DOM[type], (_, i) => !members.some(row => row[2] === i)),
    child: lastChild ? multiply(lastChild[3], R[lastChild[2]]) : ones, lcks: lastChild?.[3] ?? ones
  }
}

export function context(message, hyp, h, token, kind, rank = 0) {
  const {state} = hyp
  const {W, pi, kap, ksw, lexr, crole, ones, mwire} = message
  const [source, index] = token, word = source === 'w'
  const position = word ? index : subtreeStart(state, index)
  const cur = Math.min(state.p, state.n), next = word ? Math.min(index + 1, state.n) : cur
  const type = state.node(h).t, st = word ? 4 : TYPES.indexOf(state.node(index).t)
  const members = h !== 'M' || mwire ? modelMembers(message, hyp, h) : []
  const x = view(message, hyp, h, position, members)
  const where = state.stack.findIndex(item => item.h === h)
  const holderId = state.stack[where - 1]?.h ?? null, ancestorId = state.stack[where - 2]?.h ?? null
  const holderMembers = holderId === null || (holderId === 'M' && !mwire) ? [] : modelMembers(message, hyp, holderId)
  const ancestorMembers = ancestorId === null || (ancestorId === 'M' && !mwire) ? [] : modelMembers(message, hyp, ancestorId)
  const holder = view(message, hyp, holderId, position, holderMembers)
  const ancestor = view(message, hyp, ancestorId, position, ancestorMembers)
  const childRecord = ['CHILD', 'CLAIM', 'CONJ'].includes(kind)
  const allowed = mask(DOM[type], (key, i) => childRecord ? REF_TYPES[key]?.includes(TYPES[Math.min(st, 3)]) : i < 9)
  allowed[KI.aside] = kind === 'CHILD' || kind === 'CLAIM'
  const gate = ['PLACE', 'REOPEN', 'POINT', 'POINTC'].includes(kind)
  const nheld = Math.min(3, state.heldItems().length)
  return {
    memoKey: JSON.stringify([kind, rank, st, position, cur, nheld, word ? index : starId(hyp.kinds.get(index)[1]),
      viewKey(message, hyp, h, members), viewKey(message, hyp, holderId, holderMembers), viewKey(message, hyp, ancestorId, ancestorMembers)]),
    ks: word ? ksw[index] : hyp.kinds.get(index)[1],
    pis: word ? pi[index] : new Float32Array(pi[0].length),
    piYs: word ? new Float32Array(message.constKinds) : hyp.kinds.get(index)[0],
    st, xt: x.xt, ko: x.ko, kprev: x.last, Rprev: x.Rprev,
    dpos: kind === 'CLAIM' ? position - state.p : x.dpos, dprev: x.dprev,
    pathpre: x.pathpre, empty: x.empty, claimed: Number(kind === 'CLAIM'),
    picur: pi[cur], nheld, rank, allowed,
    ...(W && {wl0: word ? W[index] : new Float32Array(ones.length), wl1: W[next]}),
    ...(lexr && {lw0: word ? lexr[index] : message.lexRows + 1, lw1: lexr[next]}),
    ...(crole && {cr0: word ? crole[index] : new Float32Array(crole[0].length), cr1: crole[next]}),
    ...(message.starread && {star_X: x.star, star_H: holder.star}),
    child_X: x.child, xt_H: holder.xt, ko_H: holder.ko, empty_H: holder.empty, child_H: holder.child,
    kprev_H: holder.last, Rprev_H: holder.Rprev, dprev_H: holder.dprev, dpos_H: holder.dpos, pathpre_H: holder.pathpre,
    xt_A: ancestor.xt, ko_A: ancestor.ko, empty_A: ancestor.empty, child_A: ancestor.child, last_A: ancestor.last,
    kn1: kap[Math.min(cur + 1, state.n)], kn2: kap[Math.min(cur + 2, state.n)], gate,
    lcks_X: x.lcks, kcur: kap[cur], isgather: kind === 'GATHER', coordrec: gate || kind === 'GATHER'
  }
}
