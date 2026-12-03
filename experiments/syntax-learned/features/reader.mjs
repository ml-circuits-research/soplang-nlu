// Internal observations and historical comparisons for the learned-parser experiment.
import {observe} from '../../../lib/station-model/observe.mjs'
import {readRoutes, symbolOf} from '../../../lib/station-model/routes.mjs'
import {emitSyntax} from './emit-syntax.mjs'
import {stemsOf} from '../../../lib/station-model/forms.mjs'
import {buildUnits} from '../../../lib/station-model/units.mjs'
import {SURELY_A_VERB} from '../../../lib/station-model/habits.mjs'
import {linkUnits} from './links.mjs'
import {createOccurrences, matchPrototypes} from '../../../lib/station-model/occurrence.mjs'
import {openModel} from '../../../lib/station-model/training-model.mjs'

// How often the text must have shown a word as a thing, and never as a verb, before its ending no longer makes it one
// ("meeting" 104 times; "coming" 6 times, by chance).
const SURELY_A_THING = 20
export function openParserFeatures(model, options = {}) {
  const opened = openModel(model, options)
  const {legend, book, index, context, lexicon} = opened
  const names = legend.stations.map(station => station.as ?? station.name)
  // The rules drawn from the calendar files carry a letter each; `without` ("A,G") switches some off, to measure what one does.
  const withoutRules = new Set(String(options.without ?? '').split(',').filter(Boolean))
  const T = name => !withoutRules.has(name)
  lexicon.trial = T
  // (rule L) the listed words that no list confines and that are not said in passing
  if (T('L')) {
    const passing = new Set(legend.stations.filter(station => ['expression', 'filler', 'determiner', 'pronoun', 'cue', 'conjunction', 'auxiliary', 'predicate', 'negation', 'marker', 'question', 'quantity'].includes(station.name)).map(station => station.index))
    legend.compounds.keepCapital = new Set([...legend.places].filter(([word, place]) => !place.confined && !word.includes(' ') && ![...place.stations].some(station => passing.has(station))).map(([word]) => word))
  }
  context.trial = T
  const openers = new Set(model.openers ?? [])
  // the outside of an occurrence, compared with what each station's occurrences look like
  const occurrences = createOccurrences(legend)
  let prototypes = null
  if (model.occurrence && options.occurrence !== false) {
    const binary = atob(model.occurrence.vectors)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    const floats = new Float32Array(bytes.buffer), size = model.occurrence.dimensions
    prototypes = {centre: floats.subarray(0, size), prototypes: legend.stations.map((_, k) => floats.subarray((k + 1) * size, (k + 2) * size))}
  }
  const sharp = options.occurrenceWeight ?? 4
  const verbStations = new Set(legend.stations.filter(station => station.key === 'predicate').map(station => station.index))
  const exclaimStations = new Set(legend.stations.filter(station => ['expression', 'filler'].includes(station.name)).map(station => station.index))
  const otherStations = new Set(legend.stations.filter(station => station.key !== 'predicate').map(station => station.index))
  // every place but the one of a word that grades
  const notDegreeStations = new Set(legend.stations.filter(station => station.name !== 'degree').map(station => station.index))
  // every place but the one of the word a thing is named by
  const notHeadStations = new Set(legend.stations.filter(station => !(station.unit === 'entity' && station.key === 'head')).map(station => station.index))
  // the stations that say how a thing is, and the verb stations: a word kept off both names a thing
  const qualityStations = new Set(legend.stations.filter(station => station.key === 'predicate' || ['modifier', 'result_complement', 'degree'].includes(station.key)).map(station => station.index))
  // the stations that name what an entity is, and the verb stations: a word kept off both says how something is
  const headStations = new Set(legend.stations.filter(station => station.key === 'predicate' || station.unit === 'entity' && ['head', 'name'].includes(station.key)).map(station => station.index))
  const notNameStations = new Set(legend.stations.filter(station => station.name !== 'name').map(station => station.index))
  const notModifierStations = new Set(legend.stations.filter(station => station.name !== 'modifier').map(station => station.index))
  const notMarkerStations = new Set(legend.stations.filter(station => station.name !== 'marker').map(station => station.index))
  const thingStations = new Set(legend.stations.filter(station => station.unit === 'entity' || station.like !== null && legend.stations[station.like].unit === 'entity').map(station => station.index))
  // What the routes learned of a word across the whole text: a thing nearly everywhere, a verb
  // nearly everywhere, or neither.
  const size = book.symbols.length, leanings = new Map()
  lexicon.linkOf = word => legend.links.get(word)
  lexicon.leans = word => {
    if (options.typeVeto === false) return null
    if (!leanings.has(word)) {
      const id = symbolOf(index, legend, {word, shape: 'lower'})
      const mass = set => { let top = 0; for (const s of set) top = Math.max(top, book.emission[book.base[s] * size + id]); return top }
      const verb = mass(verbStations), thing = mass(thingStations), ratio = options.typeRatio ?? 30
      leanings.set(word, book.symbols[id].startsWith('~') ? null : thing > ratio * verb ? 'thing' : verb > ratio * thing ? 'verb' : null)
    }
    return leanings.get(word)
  }
  function analyse(text) {
    const tokens = observe(text, legend.compounds, legend.variants)
    if (!tokens.length) return {analyses: []}
    const tried = new Map()
    // an opener stands on its own: none of its words is the verb of what follows
    // (a word the text showed often as a verb and never as a thing may still be the verb of the opener itself: "excuse me")
    const cut = tokens.findIndex(token => token.shape === 'mark' && /^[,:;!—–-]$/u.test(token.text))
    const surelyVerb = word => { const seen = lexicon.kindsOf(word); return seen.verb >= SURELY_A_VERB && seen.thing === 0 }
    // (so may a word right before a pronoun that can only be what a verb acts on: "excuse me")
    const objectOnly = word => legend.links.get(word) === 'recipient' && !lexicon.canBe(word, 'determiner')
    if (options.openers !== false && cut >= 1 && cut <= 2 && openers.has(tokens.slice(0, cut).map(token => token.word).join(' '))) {
      for (let position = 0; position < cut; position++) if (!lexicon.anchoredVerb(tokens[position].word) && !surelyVerb(tokens[position].word) && !objectOnly(tokens[position + 1]?.word)) tried.set(position, verbStations)
    }
    // "Ana - remove", "Roadmap Rough — add a document", "thnx, looks good": one or two words that open the message, closed by
    // a comma or a dash and followed by a clause with a verb the text knows, are a heading, a name or a word said to the
    // listener. A word there that the text never showed as a verb is no verb.
    // (not when a word that joins clauses opens the part after the mark: "Reschedule, then send the invite" is two commands)
    else if (options.openers !== false && cut >= 1 && cut <= 2 && /^[,—–-]$/u.test(tokens[cut].text) && !lexicon.canBe(tokens[cut + 1]?.word, 'conjunction') &&
             tokens.slice(cut + 1).some(token => lexicon.anchoredVerb(token.word) || lexicon.kindsOf(token.word).verb >= 3 || lexicon.canBe(token.word, 'auxiliary'))) {
      for (let position = 0; position < cut; position++) {
        // (not right after a word that stands for a thing: "we overestimated — take 5 off")
        if (position > 0 && lexicon.canBe(tokens[position - 1].word, 'pronoun')) continue
        const word = tokens[position].word, next = position + 1 < cut ? tokens[position + 1] : null
        // (a word followed by what it could act on stays free to be a verb: "scratch that", "unflip it", "reschedule Review";
        // a capital on the first word with a capital after it marks a name of two words: "Roadmap Rough")
        if (next && (lexicon.canBe(next.word, 'pronoun') || lexicon.canBe(next.word, 'determiner') || next.shape === 'capital' && tokens[position].shape !== 'initial')) continue
        if (!lexicon.listed(word) && !lexicon.anchoredVerb(word) && lexicon.kindsOf(word).verb === 0) tried.set(position, verbStations)
      }
    }
    // a second opinion on every word from the outside of its occurrence
    let lift = null
    if (prototypes) {
      const matches = tokens.map((_, t) => matchPrototypes(prototypes, occurrences.outside(tokens, t)))
      lift = (t, s) => Math.exp(sharp * matches[t][s])
    }
    // one verb per clause, unless the verb before makes its object do something or the word describes
    // (a verb takes a second one after it when the text showed it taking a clause, or when the legend lists it among the verbs
    // that make their object do something: "watch him run")
    const budget = options.budget === false ? null : {
      makesDo: word => lexicon.takesClause(word) || lexicon.directs(word) || lexicon.makesDo(word),
      describes: word => lexicon.formOf(word) !== null,
      doer: word => legend.links.get(word) === 'subject',
      helper: word => lexicon.canBe(word, 'auxiliary'),
      known: word => lexicon.kindsOf(word).verb >= 3 ? (options.verbLead ?? 0) : 0
    }
    let {stations, confidence} = readRoutes(book, legend, index, tokens, tried, lift, budget)
    // what a doubt keeps a word off, and whether that is news: a word can be doubted more than once, for different reasons
    const barred = ({not, is}) => is === 'name' ? notNameStations : is === 'modifier' ? notModifierStations : is === 'marker' ? notMarkerStations : is === 'verb' ? otherStations : is === 'head' ? notHeadStations : is === 'degree' ? notDegreeStations : not === 'expression' ? exclaimStations : not === 'verb' ? verbStations : not === 'head' ? headStations : not === 'quality' ? qualityStations : thingStations
    const fresh = doubt => {
      const have = tried.get(doubt.position), more = barred(doubt)
      if (!have) return true
      if ([...more].every(station => have.has(station))) return false
      // never keep a word off every station
      return legend.stations.some(station => !have.has(station.index) && !more.has(station.index))
    }
    const read = () => {
      const units = buildUnits(tokens, stations.map(station => names[station]), lexicon)
      const {wires, doubts} = linkUnits(text, tokens, units, context)
      return {wires, doubts: [...units.doubts, ...doubts].filter(fresh)}
    }
    let first = read()
    // What the routes learned of a word across the whole text outweighs one doubtful path: a word that
    // is a thing nearly everywhere and was never shown to be a verb is not read as the action here, and
    // the other way round.
    const leaning = () => stations.flatMap((station, t) => {
      // the capital of the first word of a sentence says nothing about the word
      if (tried.has(t) || !['lower', 'initial'].includes(tokens[t].shape)) return []
      const leans = lexicon.leans(tokens[t].word), seen = lexicon.kindsOf(tokens[t].word)
      if (verbStations.has(station) && leans === 'thing' && seen.verb === 0) return [{position: t, not: 'verb'}]
      // (rule G) a word the text showed as a thing and never as a verb is no verb, whatever its ending, unless a form
      // of "be" or a word that can only be a subject stands right before it ("we are meeting Ana")
      if (T('G') && verbStations.has(station) && seen.verb === 0 && seen.thing >= SURELY_A_THING && seen.thing >= 3 * seen.quality &&
          !(t > 0 && ['predicative', 'subject'].includes(legend.links.get(tokens[t - 1].word)))) return [{position: t, not: 'verb'}]
      // a word shown only as saying how things are, never as a verb, is not the action
      if (verbStations.has(station) && seen.verb === 0 && seen.quality >= 3 && seen.quality > seen.thing) return [{position: t, not: 'verb'}]
      // a word the legend lists as a linking word or an adverb is a verb only where the text showed it as one beyond doubt
      const listed = legend.places.get(tokens[t].word)
      if (verbStations.has(station) && listed && seen.verb < 3 && ![...listed.stations].some(place => verbStations.has(place)) &&
          [...listed.stations].some(place => ['cue', 'adverb'].includes(legend.stations[place].name))) return [{position: t, not: 'verb'}]
      // the routes alone say little of a rare word: it must also have been seen as a verb where the structure left no doubt
      // (no verb stands right after a word that can only be a determiner and before the noun it opens: "the break room")
      const opened = t > 0 && t + 1 < tokens.length && names[stations[t + 1]] === 'noun' && legend.places.get(tokens[t - 1].word)?.confined &&
        [...legend.places.get(tokens[t - 1].word).stations].every(place => legend.stations[place].name === 'determiner')
      if (thingStations.has(station) && leans === 'verb' && seen.verb >= 1 && seen.thing === 0 && seen.quality === 0 && !opened) return [{position: t, not: 'thing'}]
      return []
    })
    first.doubts.push(...leaning())
    if (options.trace) console.log('first stations', stations.map((station, t) => tokens[t].word + '/' + names[station]).join(' '), '| doubts', JSON.stringify(first.doubts))
    // A verb that the structure cannot place was probably not a verb: the sentence is read
    // again with that word kept off the verb stations.
    for (let again = 0; again < 4 && first.doubts.some(fresh); again++) {
      if (options.trace) console.log('stations', stations.map((station, t) => tokens[t].word + '/' + names[station]).join(' '), '| doubts', JSON.stringify(first.doubts))
      for (const doubt of first.doubts.filter(fresh)) tried.set(doubt.position, new Set([...(tried.get(doubt.position) ?? []), ...barred(doubt)]))
      const banned = new Map(tried)
      ;({stations, confidence} = readRoutes(book, legend, index, tokens, banned, lift, budget))
      first = read()
      first.doubts.push(...leaning())
    }
    // the reading in the syntax schema: one circuit, written from the linker's wires
    return {analyses: [{sop: emitSyntax(text, tokens, first.wires, {nominalQuestion: word => legend.links.get(word) === 'nominal', verbForm: word => lexicon.formOf(word) !== null,
      quality: word => lexicon.saysHow(word) && !legend.places.has(word), naming: word => context.kindOf('relation', word) === 'label', joins: word => lexicon.canBe(word, 'conjunction'), asksWith: word => lexicon.canBe(word, 'question'), substitute: word => lexicon.tagged(word, 'substitute'),
      result: word => lexicon.takesQuality(word) || [word, ...stemsOf(word, legend.endings)].some(form => legend.links.get(form) === 'predicative')}), confidence: Math.min(...confidence)}], tokens, stations: stations.map(station => names[station]), confidence}
  }
  return {analyse, ...opened}
}
