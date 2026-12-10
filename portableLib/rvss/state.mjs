import {State} from '../state.mjs'

export const NOFF = 99
export const OFFCLIP = 12
const [WORD, CUR, PAR, ASIDE, LAST, HIST, STACK, CAND, CSTAR, LSTAR] = Array.from({length: 10}, (_, i) => i)
const offset = (p, q) => Math.max(-OFFCLIP, Math.min(OFFCLIP, p - q))
const gap = value => Array.from(value ?? '').slice(0, 3).join('')

export class PilotState extends State {
  view(version) {
    const terms = [], {p, n} = this
    function add(part, atom, off = NOFF, tok = -1) { terms.push([part, atom, off, tok]) }
    for (let d = version === 1 ? -2 : -3; d <= (version === 1 ? 2 : 4); d++) {
      const q = p + d
      if (q >= 0 && q < n) add(WORD, 'w' + d, NOFF, q)
      else add(WORD, 'w' + d + ':none')
    }
    if (p < n) {
      add(WORD, 'gap-before:' + gap(this.gaps[p]))
      add(WORD, 'gap-after:' + gap(this.gaps[p + 1]))
      add(WORD, 'pos:' + Math.min(p, 6))
      add(WORD, 'left:' + Math.min(n - p, 6))
    } else {
      add(WORD, 'end')
      add(WORD, 'gap-end:' + gap(this.gaps[n]))
    }
    const top = this.top(), current = this.node(top.h)
    this.wireTerms(add, CUR, top, current, true)
    const parent = this.stack.at(-2)
    if (parent) this.wireTerms(add, PAR, parent, this.node(parent.h), false)
    else add(PAR, 'none')
    const held = this.heldItems()
    for (const [h, depth] of held.slice(0, 6)) {
      const node = this.node(h), o = this.opener(node)
      add(ASIDE, `held:${node.t}:${Math.min(depth, 3)}`, offset(p, o), o)
    }
    add(ASIDE, 'nheld:' + Math.min(held.length, 4))
    const last = this.node(this.lastClosed)
    if (last) {
      const o = this.opener(last)
      add(LAST, `last:${last.t}:${last.parent === null ? 'held' : last.key}`, offset(p, o), o)
      add(LAST, 'last-status:' + last.status)
    } else add(LAST, 'last:none')
    add(HIST, 'h1:' + (this.hist.at(-1) ?? '^'))
    add(HIST, 'h12:' + this.hist.slice(-2).join('|'))
    add(HIST, 'since:' + Math.min(this.sincePlace, 5))
    add(STACK, 'depth:' + Math.min(this.stack.length, 8))
    add(STACK, 'stack:' + this.stack.slice(-3).map(item => this.node(item.h).t).join('/'))
    if (version >= 2 && this.stack.length > 2) {
      const grandparent = this.node(this.stack.at(-3).h)
      if (grandparent.t !== 'M') {
        const o = this.opener(grandparent)
        add(STACK, 'grand:' + grandparent.t, offset(p, o), o)
        for (const [q, k] of grandparent.words.slice(-2)) add(STACK, 'grand-word:' + k, offset(p, q), q)
      }
    }
    if (version >= 3) {
      this.starTerms(add, CSTAR, current.t === 'M' ? null : current)
      this.starTerms(add, LSTAR, last)
    }
    return terms
  }

  starTerms(add, part, node) {
    if (!node) {
      add(part, 'star:none')
      return
    }
    add(part, 'star-type:' + node.t)
    for (const [q, k] of node.words) add(part, 'star-key:' + k, NOFF, q)
    for (const c of node.children) {
      const child = this.node(c)
      add(part, `star-child:${child.key}:${child.t}`, NOFF, this.opener(child))
    }
  }

  wireTerms(add, part, entry, node, full) {
    const p = this.p
    add(part, 'type:' + node.t)
    if (node.t === 'M') {
      add(part, 'mtops:' + Math.min(node.children.length, 3))
      return
    }
    const o = this.opener(node)
    add(part, 'opener:' + node.t, offset(p, o), o)
    add(part, `at:${node.t}:${entry.at}`)
    for (const [q, k] of node.words.slice(full ? -6 : -3)) add(part, 'word:' + k, offset(p, q), q)
    for (const c of node.children.slice(full ? -5 : -2)) {
      const child = this.node(c), oc = this.opener(child)
      add(part, `child:${child.key}:${child.t}`, offset(p, oc), oc)
    }
    const filled = new Set([
      ...node.words.map(([, k]) => k),
      ...node.children.map(c => this.node(c).key),
      ...node.refs.map(([k]) => 'ref-' + k),
    ])
    for (const k of [...filled].sort()) add(part, `filled:${node.t}:${k}`)
    add(part, 'size:' + Math.min(node.words.length + node.children.length, 5))
    if (entry.held.length) add(part, 'has-held:' + Math.min(entry.held.length, 3))
  }

  candidateTerms(kind, h, depth, how, extra = '') {
    const node = this.node(h), o = this.opener(node), p = this.p
    const terms = [
      [CAND, `c:${kind}:${node.t}:${how}:${how === 'child' ? node.key : '-'}`, offset(p, o), o],
      [CAND, `c-depth:${kind}:${Math.min(depth, 4)}`, NOFF, -1],
      [CAND, `c-status:${kind}:${node.status}`, NOFF, -1],
      [CAND, `c-size:${kind}:${Math.min(node.words.length + node.children.length, 4)}`, NOFF, -1],
    ]
    const head = node.words.findLast(([, k]) => k === 'head' || k === 'verb')
    if (head) terms.push([CAND, `c-head:${kind}:${node.t}`, offset(p, head[0]), head[0]])
    if (node.parent !== null) {
      const parent = this.node(node.parent)
      terms.push([CAND, `c-holder:${kind}:${parent.t}:${parent.status === 'open' ? 'open' : 'closed'}`, NOFF, -1])
    }
    if (extra) terms.push([CAND, `c-x:${kind}:${extra}`, NOFF, -1])
    return terms
  }

  binders() {
    const current = this.node(this.top().h)
    return [this.p, current.t === 'M' ? this.n : this.opener(current)]
  }
}

export function legalMoves(state, labels, allowed, relax = false) {
  // Matches the Python reader's default LEGAL_OFF setting.
  const top = state.top(), node = state.node(top.h), t = node.t
  const held = state.heldItems()
  const hasGather = state.gatherCands().length > 0
  const hasPoint = state.nodes.size > (t === 'M' ? 0 : 1)
  const canReopen = state.closedReachable().length > 0
  const hasWord = state.p < state.n
  return labels.flatMap((label, i) => {
    if (!allowed.get(t)?.has(label)) return []
    const op = label.split(':', 1)[0]
    let legal = false
    switch (op) {
      case 'place': legal = hasWord && t !== 'M'; break
      case 'close': legal = t !== 'M' && !top.held.length && (relax || node.words.length + node.children.length > 0); break
      case 'open': legal = hasWord || held.length > 0; break
      case 'coord': legal = hasGather; break
      case 'claim': legal = held.some(([, depth]) => depth > 0); break
      case 'point': legal = hasPoint; break
      case 'reopen': legal = canReopen; break
    }
    return legal ? [i] : []
  })
}
