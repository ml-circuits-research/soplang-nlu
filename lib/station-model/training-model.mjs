import {stemsOf} from './forms.mjs'
import {attachment, headKey, SURELY_A_VERB} from './habits.mjs'
import {openMeanings, openMemory} from './meaning.mjs'
import {identity, bind, bundleInto, normalise, dot, DIMENSIONS} from './space.mjs'
import {stationTables} from './tables.mjs'

export function openModel(model, options = {}) {
  const {legend, book, index} = stationTables(model)
  const stationIndex = new Map(legend.stations.map(station => [station.name, station.index]))
  const isKnown = word => index.has(word) && !legend.places.get(word)?.confined
  const habits = model.habits ?? {}
  const meanings = openMeanings(options.meanings === false ? null : model.meanings)
  const together = new Set(habits.together ?? [])
  // a verb seen too rarely to show a habit borrows it from the verbs used like it
  const borrowed = (list, word) => {
    if (list?.includes(word)) return true
    if (options.transfer !== true || (habits.verbTotal?.[word] ?? 0) >= 20) return false
    let yes = 0, all = 0
    for (const [other, similarity] of meanings.nearest(word, 12)) {
      if ((habits.verbTotal?.[other] ?? 0) < 20 || similarity <= 0) continue
      all += similarity
      if (list?.includes(other)) yes += similarity
    }
    return all > 0 && yes / all > 0.5
  }
  const anchored = new Set(habits.anchored ?? [])
  // what the anchored frames say of a word; a form of a verb counts as that verb
  const kindsOf = word => {
    const own = habits.kinds?.[word] ?? [0, 0, 0]
    let verb = own[0], thing = own[1]
    // ("goes", "going": a verb of two letters takes the endings as well; the stems of longer words keep three letters)
    const short = legend.endings.filter(ending => word.length === ending.length + 2 && word.endsWith(ending)).map(ending => word.slice(0, -ending.length))
    for (const stem of [...stemsOf(word, legend.endings), ...short]) verb = Math.max(verb, habits.kinds?.[stem]?.[0] ?? 0)
    // the plural of a thing is a thing
    const plural = legend.forms.find(form => form.name === 'plural')?.endings ?? []
    for (const stem of stemsOf(word, plural)) thing = Math.max(thing, habits.kinds?.[stem]?.[1] ?? 0)
    return {verb, thing, quality: own[2]}
  }
  // how often each linking word was seen, beyond doubt, after a thing and after a verb
  const cueTotals = table => { const totals = {}; for (const word in table ?? {}) for (const cue in table[word]) totals[cue] = (totals[cue] ?? 0) + table[word][cue]; return totals }
  const afterThings = cueTotals(habits.attachSure?.noun), afterVerbs = cueTotals(habits.attachSure?.verb)
  const lexicon = {
    kindsOf,
    // seen as a verb where the structure left no doubt, itself or the word it is a form of
    anchoredVerb: word => anchored.has(word) || stemsOf(word, legend.endings).some(stem => anchored.has(stem)),
    nominal: word => habits.nominal?.[word] === 1 ? true : habits.nominal?.[word] === 0 ? false : undefined,
    takesClause: word => borrowed(habits.takesClause, word) && kindsOf(word).verb >= 3,
    takesQuality: word => borrowed(habits.takesQuality, word),
    gives: word => borrowed(habits.gives, word),
    asks: word => borrowed(habits.asks, word),
    directs: word => habits.directs?.includes(word) ?? false,
    // a verb that gives a name, in any of its forms ("call it Mo", "a group called g2")
    names: word => Boolean(habits.names?.includes(word) || stemsOf(word, legend.endings).some(stem => habits.names?.includes(stem))),
    // an adverb that grades what follows it: listed as a degree, or admitted as an adverb by its ending
    grades: word => (legend.places.get(word)?.stations.has(stationIndex.get('degree')) ?? false) ||
      legend.stations[stationIndex.get('adverb')].suffixes.some(suffix => word.length > suffix.length + 2 && word.endsWith(suffix)),
    phrasal: (verb, particle) => habits.phrasal?.[verb]?.includes(particle) ?? false,
    // "sort it out": the pair was seen with what it acts on standing between its two words
    // does the word link things as readily as it follows verbs: "on", "in", unlike "up" or "out"
    linksThings: word => (afterThings[word] ?? 0) >= 3 && afterThings[word] >= 0.4 * (afterThings[word] + (afterVerbs[word] ?? 0)),
    // does the verb take a thing and what that thing does, with no "to" ("let it go"): the word or the word it is a form of
    makesDo: word => [word, ...stemsOf(word, legend.endings)].some(form => legend.tags.get(form)?.has('makesdo')),
    // does a list of the legend give the word this mark
    tagged: (word, tag) => legend.tags.get(word)?.has(tag) ?? false,
    // is the word one of those whose places the language fixes
    listed: word => legend.places.has(word),
    separable: (verb, particle) => habits.separable?.[verb]?.includes(particle) ?? false,
    // is the word more often a thing than something done?
    thingFirst: word => (habits.attach?.nounTotal?.[word] ?? 0) >= (habits.verbTotal?.[word] ?? 0),
    together: (left, right) => together.has(left + ' ' + right),
    canBe: (word, station) => legend.places.get(word)?.stations.has(stationIndex.get(station)) ?? false,
    // the plural of a word seen as a thing
    pluralThing: word => {
      const endings = legend.forms.find(form => form.name === 'plural')?.endings ?? []
      return stemsOf(word, endings).some(stem => (habits.kinds?.[stem]?.[1] ?? 0) >= 3)
    },
    // grammatical number, from the forms that agree with the word on the raw text ("the board is", "the people are"):
    // 'singular', 'plural', or undefined when the text does not say
    number: word => {
      const [one, several] = habits.number?.[word] ?? [0, 0]
      return one >= 2 && one >= 3 * several ? 'singular' : several >= 2 && several >= 3 * one ? 'plural' : undefined
    },
    // the endings of a form rule of the legend ("progressive": -ing)
    endingsOf: name => legend.forms.find(form => form.name === name)?.endings ?? [],
    // a verb that the raw text shows taking an -ing form of another verb as what it does ("keep moving it")
    takesIng: word => (habits.takesIng?.[word] ?? 0) > 0,
    // a word in -s that the raw text shows as the verb said of one thing ("it faces", "the board dials") rather than as the
    // name of several things ("the highlights", "two labels", "the labels are")
    // (seen only after words that name one thing, it must have been seen there often, and never naming things, as with
    // SURELY_A_VERB; not a word that an adverb's ending admits: "sideways")
    verbOfOne: word => {
      const [afterOne, afterDoer, things] = habits.sForms?.[word] ?? [0, 0, 0]
      if (legend.stations[stationIndex.get('adverb')].suffixes.some(suffix => word.length > suffix.length + 2 && word.endsWith(suffix))) return false
      return afterDoer > things || things === 0 && afterOne + afterDoer >= SURELY_A_VERB
    },
    // a verb form in -s: it is said of a subject and never opens a command
    sForm: word => {
      const endings = legend.forms.find(form => form.name === 'plural')?.endings ?? []
      // "goes": a verb of two letters takes its ending as well (the forms of longer words are found through their stems)
      const short = endings.filter(ending => word.length === ending.length + 2 && word.endsWith(ending)).map(ending => word.slice(0, -ending.length))
      return [...stemsOf(word, endings), ...short].some(stem => (habits.kinds?.[stem]?.[0] ?? 0) >= 3)
    },
    // does the word say how a thing is: a graded form of a known word, or a word the fixed frames
    // showed as a quality far more often than as a thing
    // "longer", "smallest": a form with a grading ending of a word the text knows, not shown mostly as the name of a thing
    gradedForm: word => {
      const graded = legend.forms.find(form => form.name === 'graded'), seen = kindsOf(word)
      return !!graded && stemsOf(word, graded.endings).some(isKnown) && seen.thing < 3 * Math.max(1, seen.quality)
    },
    saysHow: word => {
      const graded = legend.forms.find(form => form.name === 'graded')
      if (graded && stemsOf(word, graded.endings).some(isKnown) && kindsOf(word).thing === 0) return true
      // "bigger": a graded form of a word that itself says how things are
      if (graded && stemsOf(word, graded.endings).some(stem => { const of = kindsOf(stem); return isKnown(stem) && of.quality >= 3 && of.quality >= of.thing })) return true
      const seen = kindsOf(word)
      return seen.quality >= 3 && seen.quality >= 3 * seen.thing
    },
    formOf: word => {
      if (legend.places.get(word)?.confined) return null
      for (const form of legend.forms) {
        if (form.name !== 'past' && form.name !== 'progressive') continue
        if (stemsOf(word, form.endings).some(isKnown)) return form.name
      }
      return null
    }
  }
  const kinds = new Map()
  for (const {unit, kind, cues} of legend.kinds) {
    if (!cues.length) kinds.set(unit + '\0', kind)
    for (const cue of cues) kinds.set(unit + '\0' + cue, kind)
  }
  // The build of an entity as one vector: every slot it has, bound to the class of its filler.
  // Two entities built alike ("a large yellow cat", "a small brown dog") have near vectors.
  const built = (tokens, unit) => {
    const sum = new Float32Array(DIMENSIONS)
    const add = (slot, filler) => bundleInto(sum, bind(identity('slot:' + slot), identity('filler:' + filler)))
    if (unit.determiner?.length) add('determiner', tokens[unit.determiner[0]].word)
    if (unit.quantity?.length) add('quantity', 'some')
    ;(unit.modifier ?? []).forEach((_, k) => add('modifier', String(k)))
    ;(unit.compound ?? []).forEach((_, k) => add('compound', String(k)))
    add('core', unit.pronoun ? 'pronoun' : unit.literal ? 'literal' : unit.name && !unit.head ? 'name' : 'head')
    return normalise(sum)
  }
  const build = (tokens, left, right) => dot(built(tokens, left), built(tokens, right))
  const memory = openMemory(options.memory === false ? null : model.memory)
  const counted = attachment(options.attachment === false ? null : habits.attach, options.transfer !== true ? undefined : word => meanings.nearest(word, 12))
  const weight = options.memoryWeight ?? 2
  const sureOnly = attachment(habits.attachSure)
  const mode = options.attachMode ?? 'current'
  const joiners = new Set(legend.kinds.filter(kind => kind.joins === 'clause').flatMap(kind => kind.cues))
  let opening = null
  const context = {
    legend, lexicon, meanings, gapping: options.gapping, kinds: options.kinds,
    joinsClauses: word => joiners.has(word),
    // two entities are alike when their heads are used alike and they are introduced alike
    // how a thing is introduced: its determiner, or that it is a pronoun, a count, something written as it stands, a bare name or a bare noun
    opener: (tokens, unit) => unit.determiner?.length ? tokens[unit.determiner[0]].word : unit.pronoun ? '~pronoun' : unit.quantity?.length ? '~count'
      : unit.literal && !unit.head ? '~literal' : unit.name && !unit.head ? '~name' : '~bare',
    alike: (tokens, left, right) => {
      opening = unit => unit.determiner?.length ? tokens[unit.determiner[0]].word : unit.pronoun ? '~pronoun' : unit.name && !unit.head ? '~name' : '~bare'
      const mode = options.alike ?? 'structure'
      if (mode === 'nearest') return 0
      const opened = opening(left) === opening(right) ? 0.3 : 0
      if (mode === 'opener') return opened
      const meant = meanings.similarity(headKey(tokens, left), headKey(tokens, right))
      if (mode === 'meaning') return meant + opened
      // structure: each entity as the bundle of its slots, each bound to what fills it
      return meant + build(tokens, left, right)
    },
    linkOf: word => legend.links.get(word),
    pairOf: word => legend.pairs.get(word),
    kindOf: (unit, cue, strict = false) => cue === null ? kinds.get(unit + '\0')
      : kinds.get(unit + '\0' + cue) ?? (strict || unit !== 'coordination' ? (unit === 'relation' ? undefined : null) : 'additive'),
    // where a relation starts: what the counts say of the verb and of the thing with this cue,
    // and how well the target suits that role of each in the memory
    attach: (verb, head, cue, target) => {
      const filler = target ? meanings.vector(target) : null
      const fit = memory.fit('v:' + verb, cue, filler) - memory.fit('n:' + head, cue, filler)
      if (mode === 'clause') return 1
      if (mode === 'entity') return -1
      if (mode === 'substitution') return sureOnly(verb, head, cue)
      if (mode === 'counts') return counted(verb, head, cue)
      if (mode === 'memory') return fit
      return counted(verb, head, cue) + weight * fit
    },
    // how strongly the verb, or a thing, holds a relation with this cue to this target
    holds: (kind, word, cue, target) => {
      const filler = target ? meanings.vector(target) : null
      const count = !counted.verb ? 0 : kind === 'verb' ? counted.verb(word, cue) : counted.thing(word, cue)
      return count + weight * memory.fit((kind === 'verb' ? 'v:' : 'n:') + word, cue, filler)
    },
    tagged: (word, tag) => legend.tags.get(word)?.has(tag) ?? false,
    hosts: options.hosts,
    // state what the words settle and mark the rest as open
    open: options.open !== false, openBelow: options.openBelow ?? 0.5,
    suits: (verb, thing) => memory.fit('v:' + verb, 'said', meanings.vector(thing)),
    // how often the text says this verb form of this thing (per occurrence of the thing)
    describes: (form, head) => (habits.describes?.[form]?.[head] ?? 0) / ((habits.attach?.nounTotal?.[head] ?? 0) + 5)
  }
  return {legend, book, index, context, lexicon, meanings, memory}
}
