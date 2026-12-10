// The syntax decoders share the constellation state of strategies/rvss/model/core.py.
function node(h, t, o) {
  return {h, t, o, words: [], atoms: [], refs: [], children: [], parent: null, key: null, status: 'open', first: null}
}

const entry = (h, at) => ({h, at, held: []})

function copyNode(value) {
  const {words, atoms, refs, children} = value
  return {...value, words: [...words], atoms: [...atoms], refs: [...refs], children: [...children]}
}

function label(move) {
  const {op, key, at, t, atoms} = move
  switch (op) {
    case 'open': return op + ':' + t + ':' + at
    case 'coord': return op + ':' + at
    case 'close': return op + ':' + atoms.map(atom => atom.join('=')).join(',')
    case 'place':
    case 'claim':
    case 'point': return op + ':' + key
    case 'reopen': return op
    default: throw Error('Unknown move ' + op)
  }
}

export class State {
  constructor(words, gaps) {
    this.words = words
    this.gaps = gaps
    this.n = words.length
    this.nodes = new Map()
    this.M = node('M', 'M', 0)
    this.stack = [entry('M', null)]
    this.p = 0
    this.hist = []
    this.lastClosed = null
    this.sincePlace = 0
    this.closedNow = new Set()
  }

  clone() {
    const state = Object.assign(Object.create(Object.getPrototypeOf(this)), this)
    state.nodes = new Map([...this.nodes].map(([h, value]) => [h, copyNode(value)]))
    state.M = copyNode(this.M)
    state.stack = this.stack.map(item => ({...item, held: [...item.held]}))
    state.hist = [...this.hist]
    state.closedNow = new Set(this.closedNow)
    return state
  }

  node(h) { return h === 'M' ? this.M : this.nodes.get(h) }
  top() { return this.stack.at(-1) }

  opener(value) {
    if (value.first !== null) return value.first
    if (value.children.length) return Math.min(...value.children.map(h => this.opener(this.node(h))))
    return Math.min(value.o, this.n - 1)
  }

  detach(h) {
    const value = this.node(h)
    if (value.parent !== null) {
      const children = this.node(value.parent).children
      children.splice(children.indexOf(h), 1)
      value.parent = null
      value.key = null
      return
    }
    const found = this.stack.find(item => item.held.includes(h))
    if (!found) throw Error('Star ' + h + ' not found')
    found.held.splice(found.held.indexOf(h), 1)
  }

  attach(h, parent, key) {
    const value = this.node(h)
    value.parent = parent
    value.key = key
    this.node(parent).children.push(h)
  }

  apply(move) {
    switch (move.op) {
      case 'open':
      case 'coord': {
        const {h, at} = move
        this.nodes.set(h, node(h, move.t ?? 'coordination', this.p))
        this.stack.push(entry(h, at))
        for (const member of move.gather ?? []) {
          this.detach(member)
          this.attach(member, h, 'conjunct')
        }
        break
      }
      case 'claim':
        this.detach(move.item)
        this.attach(move.item, this.top().h, move.key)
        break
      case 'place': {
        const value = this.node(this.top().h)
        value.words.push([this.p, move.key])
        value.first ??= this.p
        this.p += 1
        this.sincePlace = -1
        this.closedNow.clear()
        break
      }
      case 'close': {
        const {h, at, held} = this.stack.pop()
        if (held.length) throw Error('Closed with held items')
        const value = this.node(h)
        value.atoms = move.atoms
        value.status = 'closed'
        this.lastClosed = h
        this.closedNow.add(h)
        if (at === 'held') this.top().held.push(h)
        else this.attach(h, this.top().h, at)
        break
      }
      case 'reopen':
        for (const h of move.chain) {
          const value = this.node(h)
          const key = value.key
          this.detach(h)
          value.status = 'open'
          this.stack.push(entry(h, key))
        }
        break
      case 'point':
        this.node(this.top().h).refs.push([move.key, move.target])
        break
      default:
        throw Error('Unknown move ' + move.op)
    }
    this.hist.push(label(move))
    this.sincePlace += 1
  }

  done() { return this.p === this.n && this.stack.length === 1 && !this.top().held.length }

  heldItems() {
    return this.stack.slice().reverse().flatMap((item, depth) => item.held.map(h => [h, depth, 'held']))
  }

  closedReachable() {
    const result = []
    for (const [depth, item] of this.stack.slice().reverse().entries()) {
      const todo = [...this.node(item.h).children]
      while (todo.length) {
        const h = todo.pop(), value = this.node(h)
        if (value.status === 'closed' && !this.closedNow.has(h)) {
          result.push([h, depth, 'child'])
          todo.push(...value.children)
        }
      }
    }
    return result
  }

  chainTo(target) {
    const open = new Set(this.stack.map(item => item.h)), chain = []
    for (let h = target; !open.has(h); h = this.node(h).parent) {
      if (h === null) return null
      chain.unshift(h)
    }
    return chain
  }

  gatherCands() {
    const result = []
    for (const [depth, item] of this.stack.slice().reverse().entries()) {
      const parent = this.node(item.h)
      for (const h of parent.children) {
        const child = this.node(h)
        if (child.status === 'closed' && !(parent.t === 'coordination' && child.key === 'conjunct')) result.push([h, depth, 'child'])
      }
      for (const h of item.held) result.push([h, depth, 'held'])
    }
    return result
  }

  pointCands() {
    const top = this.top().h
    return [...this.nodes.keys()].filter(h => h !== top).map(h => [h, 0, 'any'])
  }
}
