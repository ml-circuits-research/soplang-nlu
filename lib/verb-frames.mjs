import {readLexicon} from './lexicon.mjs'

// the verb frames of the installed lexicon (lib/lexicon.mjs: lexicon/en.valency)

// This indexes world facts only. Strategies decide how to use a licensed frame.
export function loadVerbFrames(parse, extraFacts = []) {
  const frames = new Map()
  for (const records of [parse(readLexicon('en.valency', 'verbs.sop')), parse(readLexicon('en.valency', 'additions.sop')), extraFacts]) {
    for (const wire of records) {
      if (wire.type !== 'en.valency.verb') continue
      const lemma = JSON.parse(wire.attrs.lemma[0])
      if (!frames.has(lemma)) frames.set(lemma, new Set())
      for (const frame of wire.attrs.frame) frames.get(lemma).add(frame)
    }
  }
  return frames
}

export function loadPosUsage(parse, extraFacts = []) {
  const usage = new Map()
  for (const records of [parse(readLexicon('en.valency', 'pos.sop')), extraFacts]) {
    for (const wire of records) {
      if (wire.type !== 'en.valency.pos_usage') continue
      const lemma = JSON.parse(wire.attrs.lemma[0])
      const counts = {}
      for (const key of ['noun','verb','adjective','adverb']) {
        if (wire.attrs[key]) counts[key] = Number(wire.attrs[key][0])
      }
      usage.set(lemma, counts)
    }
  }
  return usage
}
