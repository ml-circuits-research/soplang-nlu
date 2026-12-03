// The sample and the full training census must ask the same questions.
import {features} from './probe-features.mjs'
import {contexts, grammaticalFrames, salutation} from './probe-context.mjs'
import {specifics} from './probe-specific.mjs'
import {nameFeatures, subtypes} from './name-context.mjs'

export function allFeatures(text, g, names, emit) {
  features(text, g, emit)
  contexts(text, g, emit)
  specifics(text, g, emit)
  salutation(text, g, emit)
  subtypes(text, g, emit)
  nameFeatures(text, g, names, emit)
  grammaticalFrames(text, g, emit)
}
