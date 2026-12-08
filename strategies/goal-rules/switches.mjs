// The switches of the 2026-12-08 rules stack (docs/results/2026-12-08-rules-stack): small fixes, each measured alone
// too small to show, measured together. A switch is on when SOP_GOAL_<NAME>=on, off when =off; unset, it follows
// SOP_GOAL_STACK (on/off) and then its default here.
//   timekind    the time and physical classes of the noun kind head (nounkind.py, timekind.pt): a thing read as a time
//               after a linking word or as a later complement is a time (a duration after a row that allows it); "on"
//               + a physical thing after a thing is a place, not the topic
//   discourse   discourse phrases of sequences.sop (mark=discourse: "in this case", "on the other hand") become nothing
//   implicit    the implicit-parts head fills a missing doer/object (implicit.mjs; p >= 0.9, the noun kind must fit)
//   forpurpose  "for" + a thing is the purpose only when the thing is an action word (a gerund or a verb form); else the
//               row's first candidate as before 2026-12-08 (linking.sop condition thing_action)
//   namehint    a capitalised word not at the start of a sentence that the noun kind head reads as a person or group is
//               a name (not a common noun), unless the text is in title case or capitals
export const STACK_DEFAULTS = {timekind: false, discourse: false, implicit: false, forpurpose: false, namehint: false}
export function stackOn(name) {
  const v = process.env['SOP_GOAL_' + name.toUpperCase()]
  if (v === 'on') return true
  if (v === 'off') return false
  if (process.env.SOP_GOAL_STACK === 'on') return true
  if (process.env.SOP_GOAL_STACK === 'off') return false
  return STACK_DEFAULTS[name] ?? false
}
