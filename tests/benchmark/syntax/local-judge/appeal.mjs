// Appeal of the local judge: a rejection by the part-by-part pass is checked once more in a separate short call that
// holds only the circuit, the complaint and the rules about what passes (the "not judged" paragraph and "Readings that
// pass" of the digest). The model answers "break" (a real break of a rule) or "passes"; the rejection stands when
// P(break) reaches the appeal threshold. Meant to cut unjustified over-rejections: each rejection costs a DeepSeek call.
export function passRules(digest) {
  const notJudged = /What is NOT judged:[^\n]*/u.exec(digest)?.[0] ?? ''
  const passes = /Readings that pass[\s\S]*?(?=\nHow to check each part:)/u.exec(digest)?.[0] ?? ''
  return `${notJudged}\n\n${passes.trim()}`
}

export function appealPrompt(text, view, part, rules) {
  return `A judge of syntax circuits marked one part of a circuit wrong. A circuit was written for a message by a formalizer that saw only the words; it is shown as numbered parts, "#n" refers to part n. Decide whether the complaint is a real break of the rules, or whether the part is one of the readings that pass, or a plausible reading that a later step can complete.

RULES ABOUT WHAT PASSES:
${rules}

Message: ${JSON.stringify(text)}
Parts:
${view.parts.map(p => `${p.label} ${p.line}`).join('\n')}

Complaint about part ${part.label}: wrong ${part.grade ?? ''} ${part.note ?? ''}

Is this a real break of a rule (answer "break"), or does the part pass (answer "passes")? A real break is a word that is a verb held as no verb, a word that is no verb held as a verb, a clear question or command in the wrong form, the words of one thing split or two things merged, a wrong head, a wrong subject, or a tie the words rule out. Answer with one word: break or passes.`
}

/** P(break) from the log-probabilities of the first answer token. */
export function readBreak(out) {
  const tok = out?.tokens?.find(t => /\S/u.test(t.t))
  if (!tok) return null
  let b = 0, p = 0
  for (const [t, lp] of tok.top) { if (/^\s*b/iu.test(t)) b += Math.exp(lp); else if (/^\s*p/iu.test(t)) p += Math.exp(lp) }
  return b + p > 0 ? b / (b + p) : (/^\s*b/iu.test(tok.t) ? 1 : 0)
}
