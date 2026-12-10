import {State} from '../state.mjs'
import {TYPES, KEYS, KI, OPEN_TYPES, FORMS, DOM, POINT_KEYS, SINGLE_REFS, subtreeStart, holderCode, filledRefs,
  conjunctOK, gatherCandidates, reopenCandidates, pointCandidates, closeGate, endAsksOpen, legalOpen, placeOK, modelMembers, membersKey, context} from './context.mjs'

const MASKED = -1e9
const valid = score => score > -1e8
const logSigmoid = x => -Math.max(0, -x) - Math.log1p(Math.exp(-Math.abs(x)))
const order = values => Array.from(values, (_, i) => i).sort((a, b) => values[b] - values[a])
function logSoftmax(values) {
  const max = Math.max(...values)
  const norm = Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0))
  return values.map(value => value - max - norm)
}

function start(words, gaps) {
  return {state: new State(words, gaps), logp: 0, openCount: 0, moves: [], openIndices: new Map(),
    kinds: new Map(), reopened: new Set(), done: false}
}

function clone(hyp) {
  return {...hyp, state: hyp.state.clone(), moves: [...hyp.moves], openIndices: new Map(hyp.openIndices),
    kinds: new Map(hyp.kinds), reopened: new Set(hyp.reopened)}
}

function apply(hyp, move) {
  hyp.state.apply(move)
  hyp.moves.push(move)
}

function normalize(moves) {
  const result = moves.map(move => {
    const {op, t, h, gather, key, atoms, item, chain, target} = move
    switch (op) {
      case 'open': return [op, t, h]
      case 'coord': return [op, h, [...gather].sort((a, b) => a - b)]
      case 'place': return [op, key]
      case 'close': return [op, [...atoms].sort()]
      case 'claim': return [op, item, key]
      case 'reopen': return [op, chain]
      case 'point': return [op, key, target]
      default: return [op]
    }
  })
  for (let i = 0; i < result.length;) {
    let end = i
    while (result[end]?.[0] === 'claim') end++
    if (end > i + 1) result.splice(i, end - i, ...result.slice(i, end).sort((a, b) => a[1] - b[1] || a[2].localeCompare(b[2])))
    i = Math.max(i + 1, end)
  }
  return JSON.stringify(result)
}

function signature(state) {
  const spans = new Map()
  function span(h) {
    if (!spans.has(h)) {
      const value = state.node(h)
      spans.set(h, [...new Set([...value.words.map(([p]) => p), ...value.children.flatMap(span)])].sort((a, b) => a - b))
    }
    return spans.get(h)
  }
  const rows = [...state.nodes].map(([h, value]) => JSON.stringify([value.t, value.words, value.key, value.atoms,
    span(h), value.parent === 'M' || value.parent === null ? null : span(value.parent)]))
  return [...new Set(rows)].sort().join('\n')
}

const messageCaches = new WeakMap()

export class Decoder {
  constructor(message, {branch, beam, oracle, branchAtoms = false, endGather = false}) {
    this.message = message
    this.beam = beam
    this.branch = branch
    this.branchAtoms = branchAtoms
    this.endGather = endGather
    this.oracle = oracle
    if (!messageCaches.has(message)) messageCaches.set(message, {scores: new Map(), kinds: new Map()})
    this.cache = messageCaches.get(message)
  }

  oracleNext(hyp) { return this.oracle?.[hyp.moves.length] }
  followsOracle(hyp) { return !this.oracle || normalize(hyp.moves) === normalize(this.oracle.slice(0, hyp.moves.length)) }

  *close(hyp, branchKeys) {
    const {message, branch, branchAtoms} = this
    const {state} = hyp, h = state.top().h, value = state.node(h), type = TYPES.indexOf(value.t)
    const members = modelMembers(message, hyp, h)
    const origin = subtreeStart(state, h)
    const key = JSON.stringify([type, membersKey(members)])
    if (!this.cache.kinds.has(key)) this.cache.kinds.set(key, message.wireKind({members, origin, type}))
    const kind = this.cache.kinds.get(key)
    hyp.kinds.set(h, kind)
    const below = state.stack.at(-2).h, next = this.oracleNext(hyp)
    let atomsOptions = [[[], 0]]
    if (value.t === 'clause' || value.t === 'relation') {
      const empty = KEYS.map((key, i) => DOM[value.t].includes(key) && !members.some(row => row[2] === i))
      const scores = message.form({piY: kind[0], cur: Math.min(state.p, state.n), op: state.opener(value),
        empty, type, holder: holderCode(state, below)})
      const verb = value.words.some(([, key]) => key === 'verb')
      const forms = value.t === 'clause' ? [2, 3, 4, 5, 6].filter(i => (FORMS[i] === 'fragment') !== verb) : [0, 1]
      forms.sort((a, b) => scores[b] - scores[a])
      const requested = next?.op === 'close' ? value.t === 'clause' ? FORMS.indexOf(next.atoms.find(([k]) => k === 'form')?.[1]) :
        Number(next.atoms.some(([k]) => k === 'attachment')) : -1
      const selected = forms.includes(requested) ? [requested] :
        forms.slice(0, branchAtoms ? 2 : 1).filter((i, j) => !j || scores[i] > scores[forms[0]] - branch)
      atomsOptions = selected.map(i => [value.t === 'clause' ? [['form', FORMS[i]]] :
        i === 1 ? [['attachment', 'ambiguous']] : [], scores[i]])
    }
    if (hyp.reopened.has(h)) {
      return atomsOptions.map(([atoms, score]) => {
        const successor = clone(hyp)
        apply(successor, {op: 'close', atoms})
        successor.logp += score
        return successor
      })
    }
    const [[row]] = yield [context(message, hyp, below, ['c', h], 'CHILD')]
    const scores = [...row]
    if (below !== 'M') {
      if (!message.parity2) for (const key of filledRefs(state, below)) if (SINGLE_REFS.has(key)) scores[KI[key]] = MASKED
      if (!conjunctOK(state, below, h)) scores[KI.conjunct] = MASKED
    }
    let choices = order(scores).slice(0, branchKeys ? 2 : 1)
    if (this.oracle) {
      const expected = this.oracle[hyp.openIndices.get(h)]?.at
      choices = [expected === 'held' ? KI.aside : KI[expected]].filter(i => valid(scores[i]))
      if (next?.op === 'close') {
        const exactly = atomsOptions.filter(([atoms]) => JSON.stringify([...atoms].sort()) === JSON.stringify([...next.atoms].sort()))
        if (exactly.length) atomsOptions = exactly
      }
    }
    function closeAt(key, atoms, score) {
      const successor = clone(hyp)
      const at = key === KI.aside ? 'held' : KEYS[key], index = successor.openIndices.get(h)
      successor.state.top().at = at
      successor.moves[index] = {...successor.moves[index], at}
      apply(successor, {op: 'close', atoms})
      successor.logp += score
      return successor
    }
    const result = choices.filter((i, j) => valid(scores[i]) && (!j || scores[i] >= scores[choices[0]] - branch))
      .flatMap(i => atomsOptions.map(([atoms, score]) => closeAt(i, atoms, score + scores[i])))
    return result.length ? result : [closeAt(KI.aside, atomsOptions[0][0], 0)]
  }

  *open(hyp, type, forceClaim, alternate) {
    const {message, branchAtoms, branch} = this
    const successor = clone(hyp), {state} = successor, top = state.top().h
    const h = state.nodes.size
    const second = []
    let move = {op: 'open', t: type, h, at: 'top'}
    if (type === 'coordination') {
      const candidates = gatherCandidates(state)
      const [, gates] = yield candidates.map((id, i) => context(message, successor, top, ['c', id], 'GATHER', Math.min(i, 7)))
      const scores = gates.map(row => row[6])
      let picks = candidates.filter((_, i) => scores[i] > 0)
      if (!picks.length) picks = [candidates[order(scores)[0]]]
      const best = picks.reduce((a, b) => scores[candidates.indexOf(a)] >= scores[candidates.indexOf(b)] ? a : b)
      picks = picks.filter(id => state.node(id).t === state.node(best).t)
      if (this.endGather && state.p >= state.n) {
        const children = state.node(top).children
        for (const key of filledRefs(state, top)) {
          if (!SINGLE_REFS.has(key)) continue
          const repeat = children.filter(id => state.node(id).key === key)
          if (repeat.length > 1 && repeat.every(id => candidates.includes(id) && state.node(id).t === state.node(repeat[0]).t)) {
            picks = candidates.filter(id => repeat.includes(id) || (picks.includes(id) && state.node(id).t === state.node(repeat[0]).t))
            break
          }
        }
      }
      const next = this.oracleNext(successor)
      if (next) {
        if (next.op !== 'coord' || next.gather.some(id => !candidates.includes(id))) return []
        picks = [...next.gather]
      }
      if (alternate?.[0] === 'gather') {
        const id = candidates[alternate[1]]
        picks = picks.includes(id) ? picks.filter(candidate => candidate !== id) : [...picks, id]
        if (!picks.length) return []
      } else if (!alternate && branchAtoms && candidates.length > 1) {
        const i = order(scores.map(value => -Math.abs(value)))[0]
        second.push([Math.abs(scores[i]), 'gather', i])
      }
      successor.logp += scores.reduce((sum, score, i) => sum + logSigmoid(picks.includes(candidates[i]) ? score : -score), 0)
      move = {op: 'coord', h, at: 'top', gather: picks.sort((a, b) => subtreeStart(state, a) - subtreeStart(state, b))}
    }
    successor.openIndices.set(h, successor.moves.length)
    apply(successor, move)
    const held = state.heldItems().filter(([, depth]) => depth > 0).map(([id]) => id)
    if (held.length) {
      const [rows] = yield held.map(id => context(message, successor, h, ['c', id], 'CLAIM'))
      const selected = new Map(), used = new Set()
      for (const i of order(rows.map(row => Math.max(...row)))) {
        const scores = [...rows[i]]
        if (!conjunctOK(state, h, held[i])) scores[KI.conjunct] = MASKED
        if (!message.parity2) for (const key of used) if (SINGLE_REFS.has(key)) scores[KI[key]] = MASKED
        const [best, rival] = order(scores)
        let key = best
        if (this.oracle) {
          let requested
          for (const claim of this.oracle.slice(successor.moves.length)) {
            if (claim.op !== 'claim') break
            if (claim.item === held[i]) requested = claim.key
          }
          key = KI[requested] ?? KI.aside
          if (!valid(scores[key])) return []
        }
        if (alternate?.[0] === 'claim' && alternate[1] === i) key = alternate[2]
        else if (!alternate && branchAtoms && valid(scores[rival])) second.push([scores[best] - scores[rival], 'claim', i, rival])
        selected.set(i, key)
        used.add(KEYS[key])
        successor.logp += scores[key]
      }
      if (forceClaim && [...selected.values()].every(key => key === KI.aside)) {
        const i = order(held.map(id => subtreeStart(state, id)))[0]
        const scores = [...rows[i]]
        scores[KI.aside] = MASKED
        const key = order(scores)[0]
        if (valid(scores[key])) selected.set(i, key)
      }
      for (const [i, key] of [...selected].sort((a, b) => subtreeStart(state, held[a[0]]) - subtreeStart(state, held[b[0]]))) {
        if (key !== KI.aside) apply(successor, {op: 'claim', item: held[i], key: KEYS[key]})
      }
    }
    if (message.rp) yield* this.point(successor, h)
    successor.openCount++
    const result = [successor]
    second.sort((a, b) => a[0] - b[0])
    if (second[0]?.[0] < branch) {
      try { result.push(...(yield* this.open(hyp, type, forceClaim, second[0].slice(1)))) } catch {}
    }
    return result
  }

  *point(hyp, h) {
    const {message} = this, {state} = hyp, value = state.node(h)
    const token = ['w', Math.min(state.p, state.n)]
    const [, [gates]] = yield [context(message, hyp, h, token, 'POINT')]
    const filled = new Set([...filledRefs(state, h), ...value.refs.map(([key]) => key)])
    const candidates = POINT_KEYS.map(key => DOM[value.t].includes(key) && !(SINGLE_REFS.has(key) && filled.has(key)) ?
      pointCandidates(state, key).filter(id => key !== 'conjunct' || conjunctOK(state, h, id)) : [])
    const scores = logSoftmax([0, ...candidates.map((list, i) => list.length ? gates[9 + i] : MASKED)])
    const next = this.oracleNext(hyp)
    const requested = next?.op === 'point' ? 1 + POINT_KEYS.indexOf(next.key) : 0
    const i = this.oracle && valid(scores[requested]) ? requested : order(scores)[0]
    hyp.logp += scores[i]
    if (i === 0) return
    const list = candidates[i - 1]
    const [, rows] = yield list.map((id, rank) => context(message, hyp, id, token, 'POINTC', Math.min(rank, 7)))
    const choices = logSoftmax(rows.map(row => row[13]))
    const expected = next?.op === 'point' ? list.indexOf(next.target) : -1
    const selected = expected >= 0 ? expected : order(choices)[0]
    apply(hyp, {op: 'point', key: POINT_KEYS[i - 1], target: list[selected]})
    hyp.logp += choices[selected]
  }

  *reopen(hyp) {
    const {message, branch} = this, {state} = hyp
    const candidates = reopenCandidates(state)
    const [, rows] = yield candidates.map((h, rank) => context(message, hyp, h, ['w', state.p], 'REOPEN', Math.min(rank, 7)))
    const scores = logSoftmax(rows.map(row => row[8])), next = this.oracleNext(hyp)
    const choices = this.oracle ? [next?.op === 'reopen' ? candidates.indexOf(next.chain.at(-1)) : -1].filter(i => i >= 0) : order(scores).slice(0, 2)
    const result = []
    for (const [j, i] of choices.entries()) {
      if (j && scores[i] < scores[choices[0]] - branch) break
      const successor = clone(hyp), chain = successor.state.chainTo(candidates[i])
      if (!chain) continue
      apply(successor, {op: 'reopen', chain})
      for (const id of chain) successor.reopened.add(id)
      successor.logp += scores[i]
      successor.openCount++
      result.push(successor)
    }
    return result
  }

  *step(initial) {
    const {message, beam, branch} = this
    const result = [], todo = [[initial, true]]
    for (let count = 0; todo.length && count < 200; count++) {
      const [hyp, canAskClose] = todo.pop()
      if (!this.followsOracle(hyp)) continue
      const {state} = hyp, {h, held} = state.top(), atEnd = state.p >= state.n
      const token = ['w', Math.min(state.p, state.n)]
      if (canAskClose) {
        const close = closeGate(state, hyp.openCount, message.parity2)
        if (close === 'forced') {
          const successors = yield* this.close(hyp, false)
          todo.push(...successors.map(value => [value, true]))
          continue
        }
        if (atEnd && close === null) {
          if (endAsksOpen(state, hyp.openCount)) todo.push([hyp, false])
          else { hyp.done = true; result.push(hyp) }
          continue
        }
        if (close === 'gate') {
          const [, [gates]] = yield [context(message, hyp, h, token, 'PLACE')]
          const closeScore = logSigmoid(gates[0]), stayScore = logSigmoid(-gates[0])
          if (closeScore > stayScore - branch) {
            const closed = clone(hyp)
            closed.logp += closeScore
            const successors = yield* this.close(closed, true)
            todo.push(...successors.map(value => [value, true]))
          }
          if (stayScore > closeScore - branch) {
            const stay = clone(hyp)
            stay.logp += stayScore
            todo.push([stay, false])
          }
          continue
        }
        todo.push([hyp, false])
        continue
      }
      const [[keys], [gates]] = yield [context(message, hyp, h, token, 'PLACE')]
      const legal = legalOpen(state, hyp.openCount, message.rp,
        hyp.moves.at(-1)?.op !== 'reopen' && reopenCandidates(state).length > 0, message.parity2)
      const scores = logSoftmax([gates[1], gates[2], gates[3], gates[4], gates[5], gates[7]]
        .slice(0, legal.length).map((score, i) => legal[i] ? score : MASKED))
      const next = this.oracleNext(hyp)
      const forced = this.oracle ? next ? next.op === 'open' ? OPEN_TYPES.indexOf(next.t) :
        ({place: 0, coord: 4, reopen: 5}[next.op] ?? -1) : atEnd ? 0 : null : null
      const choices = order(scores)
      for (const i of choices) {
        if (forced !== null && i !== forced) continue
        if (!valid(scores[i]) || (forced === null && scores[i] < scores[choices[0]] - branch)) break
        if (i === 0) {
          if (atEnd) {
            if (h === 'M' && !held.length) {
              const done = clone(hyp)
              done.logp += scores[i]
              done.done = true
              result.push(done)
            }
            continue
          }
          const placement = [...keys]
          for (const key of ['verb', 'head']) if (!placeOK(state, h, key)) placement[KI[key]] = MASKED
          const picks = this.oracle ? next?.op === 'place' ? [KI[next.key]] : [] : order(placement).slice(0, 2)
          for (const [j, key] of picks.entries()) {
            if (!valid(placement[key]) || (j && placement[key] < placement[picks[0]] - branch)) continue
            const successor = clone(hyp)
            successor.logp += scores[i] + placement[key]
            apply(successor, {op: 'place', key: KEYS[key]})
            successor.openCount = 0
            result.push(successor)
          }
        } else {
          const successor = clone(hyp)
          successor.logp += scores[i]
          const alternatives = i === 5 ? yield* this.reopen(successor) : yield* this.open(successor, OPEN_TYPES[i], atEnd)
          todo.push(...alternatives.map(value => [value, i !== 5]))
        }
      }
      if (todo.length > 4 * beam) {
        todo.sort((a, b) => a[0].logp - b[0].logp)
        todo.splice(0, todo.length - 4 * beam)
      }
    }
    return this.oracle ? result.filter(hyp => this.followsOracle(hyp)) : result
  }

  async read(words, gaps) {
    let beam = [start(words, gaps)]
    for (let i = 0; i <= words.length; i++) {
      const work = beam.map(hyp => hyp.done ? null : this.step(hyp))
      let tasks = work.map((generator, j) => generator ? generator.next() : {done: true, value: [beam[j]]})
      while (tasks.some(task => !task.done)) {
        const inputs = tasks.flatMap(task => task.done ? [] : task.value)
        const fresh = new Map()
        for (const input of inputs) if (!this.cache.scores.has(input.memoKey)) fresh.set(input.memoKey, input)
        if (fresh.size) {
          const [keys, gates] = await this.message.score([...fresh.values()])
          let index = 0
          for (const key of fresh.keys()) {
            this.cache.scores.set(key, [keys[index], gates[index]])
            index++
          }
        }
        const scores = inputs.map(input => this.cache.scores.get(input.memoKey))
        let offset = 0
        tasks = tasks.map((task, j) => {
          if (task.done) return task
          const end = offset + task.value.length
          const part = scores.slice(offset, end)
          const result = work[j].next([part.map(pair => pair[0]), part.map(pair => pair[1])])
          offset = end
          return result
        })
      }
      const next = tasks.flatMap(task => task.value)
      if (!next.length) break
      beam = next.sort((a, b) => b.logp - a.logp).slice(0, this.beam)
      if (beam.every(hyp => hyp.done)) break
    }
    const finished = beam.filter(hyp => hyp.done && hyp.state.done() &&
      (!this.oracle || hyp.moves.length === this.oracle.length && this.followsOracle(hyp)))
    if (!finished.length) throw Error('no finished reading')
    const seen = new Set()
    return finished.flatMap(hyp => {
      const id = signature(hyp.state)
      if (seen.has(id)) return []
      seen.add(id)
      return [{moves: hyp.moves, logp: Math.round(hyp.logp * 1000) / 1000}]
    })
  }
}
