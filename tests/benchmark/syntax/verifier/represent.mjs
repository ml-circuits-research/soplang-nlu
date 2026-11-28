// The text the verifier reads for one circuit: the circuit in its normal form (wires named in the order of their
// words, so the writer of the circuit cannot be told), with the "syntax." prefix of the wire types left out to save
// tokens. Training and scoring both use this function, so the model always sees the same form.
import {normalForm} from '../lib.mjs'

/** @returns {sop, core, input} for a valid circuit; null for a circuit that is not valid for the message. */
export function modelInput(text, sop) {
  const normal = typeof sop === 'string' && sop ? normalForm(text, sop) : null
  if (!normal?.core) return null
  return {sop: normal.sop, core: normal.core, input: normal.sop.replaceAll(' syntax.', ' ')}
}
