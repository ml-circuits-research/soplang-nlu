import {createReadStream, openSync, closeSync, existsSync, writeFileSync, writeSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join} from 'node:path'
import {alignedWires} from '../lib.mjs'
import {indexGraph, representation} from './representations.mjs'
import {majority} from './repair.mjs'

const explanations = {
  'later sentence opening with and/then/so':
    'A connective may introduce a new utterance or explicitly join earlier content. An intervening clause can make a different earlier conjunct plausible.',
  'later sentence opening with I + predicate':
    'A second sentence may explain the first or begin an independent utterance. Direct links and absence of a direct link are both possible. The nearest finite clause is a comparison point, not a required governor.',
  'at clock time': 'A following zone or another noun can make the hour a dependent. A coordinated time can be the endpoint.',
  'at clock + zone': 'Compare like suffixes. Repair the internal head only where the clock is the marked endpoint.',
  'at hour + am/pm': 'Keep longer names, independent endpoints and coordination intact.',
  'bare clock + zone nominal': 'Both words constitute the entire nominal. No external link changes.',
  'bare hour + am/pm nominal': 'Both words constitute the entire nominal. No external link changes.',
  'from number to number':
    'Share the start of two explicit markers when the second starts at the bare first number. Two different external governors can express a different scope.',
  'from opposite grades to grade + noun':
    'The trailing noun can describe the ordering as a whole, or form a nominal with the second grade.',
  'row + number':
    'Split an identifying number off as a nominal with an unmarked tie. A number quantifying the next noun has a different reading.',
  'row + letter':
    'Use the letter as head inside an isolated two-word name. A verbal reading or a following pronoun has a different structure.',
  'opening detached nominal':
    'Move only an otherwise empty fragment with one complement and no incoming links. Its nominal already precedes the other words.',
  'in-place wh after be':
    'Correct a single copular clause with a preceding subject and a wh complement. Free relatives and embedded clauses need different forms.',
  'something + following word': 'This surface frame includes descriptions, time adjuncts, particles and new clauses.',
  'something + postpositive adjective':
    'Transfer an independently tagged positive adjective in an object-selection frame. Leave possible adverbs, secondary predicates, coordinated descriptions and wider attachments for review.',
  'let’s go ahead and verb':
    'Tie the contiguous pair of subjectless verbs under let. Keep a separate subject, a larger coordination or an embedded command for review.',
  'hyphenated numeric pair':
    'The hyphen also occurs in identifiers, names, scores and multi-part numbers. Within ranges the surrounding noun may be a unit or an independent governor.',
  'noun + hyphenated numeric pair after determiner':
    'The preceding word can itself be a modifier or a marker. A name and an hour range can have the same written shape.',
  'opening then':
    'Initial then can order the action in time or connect it to earlier speech. The judges’ former blanket discourse rule excluded the temporal reading.',
  'opening now': 'Now can give the time or address the listener. Now that can introduce a clause.',
  'opening so': 'A listener connective, a degree modifier and a clause introduced by so can all open a message.',
  'comparative + than':
    'A nominal, a finite standard of comparison, a quantified measure and an alternative joined by rather than are different constructions.',
  'more/less than + number + unit':
    'A two-word marker from a clause to the measured nominal can be split without changing either endpoint. A threshold inside a prepositional object can instead quantify that object.',
  'fronted wh with final preposition':
    'The last word can be a particle, or link to an intervening nominal. Front position alone does not identify its endpoint.',
  'verb + it + particle':
    'A following nominal can be the object of a preposition. At clause end a particle and a stranded marker can look alike.',
  'auxiliary + contracted negation':
    'Split a contraction spanning one auxiliary slot when the clause has a separate main verb. A finite main verb can itself carry negation.',
  'modal + have + participle shape':
    'Been can be a further auxiliary before a following participle. Lexical have can take an object with a participial description.',
  'one of + determiner':
    'Split a quantity folded into a single nominal only when its incoming governor can be preserved unambiguously.',
  'number + plural unit':
    'A quoted name, a compound or a longer duration can contain the same pair. Count the whole nominal before changing its head.',
  'as much as': 'Measure, equality comparison and degree adjunct can cover different spans.',
  'hesitation spelling': 'Settled previously. Some matching spellings are names, abbreviations or mentioned content.'
}
const seeds = new Set([
  'from opposite grades to grade + noun',
  'noun + hyphenated numeric pair after determiner',
  'row + letter',
  'opening detached nominal',
  'in-place wh after be',
  'something + postpositive adjective',
  'let’s go ahead and verb',
  'hesitation spelling'
])
const splits = ['syntactic', 'nlu']
const sortedForms = group =>
  Object.entries(group?.forms ?? {}).sort((a, b) => b[1].votes - a[1].votes || a[0].localeCompare(b[0]))
function flags(group) {
  return sortedForms(group)
    .slice(1)
    .some(([, f]) => f.rows >= 20 && f.rows / group.rows >= 0.05)
}
async function* records(file) {
  for await (const line of createInterface({input: createReadStream(file), crlfDelay: Infinity})) yield JSON.parse(line)
}
const md = value =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('|', '&#124;')
    .replace(/[\r\n]+/gu, '<br>')
const keyOf = (split, text, label) => JSON.stringify([split, text, label])
export async function report(out, stats, cases) {
  const changes = new Map(),
    totals = {},
    all = {syntactic: new Set(), nlu: new Set()}
  const plan = join(out, 'plan.jsonl'),
    applied = existsSync(join(out, 'applied.json'))
  if (existsSync(plan))
    for await (const r of records(plan)) {
      changes.set(keyOf(r.split, r.text, r.label), r)
      all[r.split].add(r.text)
      for (const edit of r.edits) {
        const bySplit = (totals[edit.name] ??= {syntactic: new Set(), nlu: new Set()})
        bySplit[r.split].add(r.text)
      }
    }
  const names = Object.keys(cases).sort(),
    flagged = names.filter(n => splits.some(s => flags(stats[s].cases[n])))
  const selected = new Set([...flagged, ...Object.keys(totals), ...seeds])
  const fd = openSync(join(out, 'affected-rows.jsonl'), 'w')
  let affected = 0
  for await (const row of records(join(out, 'observations.jsonl'))) {
    const hits = [],
      graphs = new Map()
    for (const h of row.hits ?? []) {
      const training = majority(stats.syntactic.cases[h.name])
      if (!selected.has(h.name) || training === h.form) continue
      const change = changes.get(keyOf(row.split, row.text, h.label))
      let after = h.form
      if (change) {
        if (!graphs.has(h.label)) graphs.set(h.label, indexGraph(alignedWires(row.text, change.sop)))
        after = representation(graphs.get(h.label), h, row.text)
      }
      hits.push({
        construction: h.name,
        label: h.label,
        words: [h.i, h.j],
        before: h.form,
        majority: training ?? null,
        [applied ? 'after' : 'planned']: after,
        decision: after !== h.form ? (applied ? 'changed' : 'planned') : training ? 'retained' : 'no majority'
      })
    }
    if (hits.length) {
      writeSync(fd, JSON.stringify({split: row.split, text: row.text, hits}) + '\n')
      affected++
    }
  }
  closeSync(fd)
  const lines = [
    '# Syntax labelling conventions',
    '',
    ...splits.map(
      s =>
        `- \`${s}/\` had ${stats[s].rows.toLocaleString('en-US')} rows, ${stats[s].labels.toLocaleString('en-US')} populated circuit cells, ${stats[s].unlabelled} empty primary labels and ${stats[s].invalidCandidates} invalid candidate circuits.`
    ),
    '',
    `The detector tested ${names.length} local constructions. ${flagged.length} had a non-leading form on at least 20 distinct texts and 5% of matching texts in either split. Each word occurrence in each populated circuit has one vote. The majority must exceed half of training votes. Multiple occurrences or alternative labels may put one text in several forms. Counts for the benchmark are independent.`,
    '',
    'The tables use the original labels. Every example is a complete message. An example appears once when only one distinct text has that form. Offsets in the JSONL count schema words from zero. Nested probes can describe the same occurrence. The linked-span rule allows a tie across messages only when the words support it. The repairs use local word spans and existing links. The opening-fragment edit moves a wordless wire and adds no link.',
    '',
    `## ${applied ? 'Applied' : 'Planned'} changes`,
    '',
    '| Construction | Training texts | Held-out texts |',
    '|---|---:|---:|',
    ...Object.entries(totals)
      .sort()
      .map(([n, bySplit]) => `| ${n} | ${bySplit.syntactic.size} | ${bySplit.nlu.size} |`),
    `| **Distinct texts** | **${all.syntactic.size}** | **${all.nlu.size}** |`,
    '',
    `The plan covers ${changes.size} circuit cells. The affected-row ledger contains ${affected} texts with minority evidence, including retained readings. Changes are attributed once per text and editing construction. A more specific repair may also settle a broader probe.`,
    '',
    '## Judge rules',
    '',
    'The temporal reading of initial “then” now passes as a clause modifier. Direct copular questions with an in-place wh complement are interrogative. In a two-part clock nominal, the half-day suffix is head, while a clock followed by a zone abbreviation is itself head. The rules clarify the shared governor of a numeric range, an identifying description after “something”, and the nonfinite verbs coordinated under “let”. They record the usual form of “one of” before a determiner and the usual final placement of the empty fragment for a detached opening nominal.',
    '',
    '## Constructions for review',
    '',
    '| Construction | Threshold reached in | Training majority | Judge rule before this audit | Decision and remaining ambiguity |',
    '|---|---|---|---|---|'
  ]
  for (const n of [...selected].sort()) {
    const why =
      splits.filter(s => flags(stats[s].cases[n])).join(', ') ||
      (seeds.has(n) ? 'seed below threshold' : 'repair below threshold')
    lines.push(
      `| ${md(n)} | ${why} | ${md(majority(stats.syntactic.cases[n]) ?? 'No absolute majority')} | ${md(cases[n])} | ${md(explanations[n] ?? 'Keep distinct possible readings for the owner.')} |`
    )
  }
  lines.push(
    '',
    '## Forms and example texts',
    '',
    '| Construction | Split | Form | Occurrences | Distinct texts | Share of matching texts | Example texts |',
    '|---|---|---|---:|---:|---:|---|'
  )
  for (const n of [...selected].sort())
    for (const split of splits) {
      const group = stats[split].cases[n]
      for (const [f, d] of sortedForms(group))
        lines.push(
          `| ${md(n)} | ${split} | ${md(f)} | ${d.votes} | ${d.rows} | ${((100 * d.rows) / group.rows).toFixed(1)}% | ${d.examples.map(e => md(e.text)).join('<br><br>')} |`
        )
    }
  lines.push(
    '',
    '## Other probes below threshold',
    '',
    '| Construction | Training texts | Held-out texts | Training majority |',
    '|---|---:|---:|---|'
  )
  for (const n of names.filter(n => !selected.has(n)))
    lines.push(
      `| ${md(n)} | ${stats.syntactic.cases[n]?.rows ?? 0} | ${stats.nlu.cases[n]?.rows ?? 0} | ${md(majority(stats.syntactic.cases[n]) ?? 'No absolute majority')} |`
    )
  lines.push(
    '',
    'The complete distributions for every probe, including below-threshold forms, are in `counts.json`. Blank circuits cast no vote. The adjective probe uses the pinned CPU tagger to identify a syntactic shape independently of the labels. WordNet screens out possible adverbs for the narrower rewrite. The other probes use the message and its aligned circuit directly.',
    ''
  )
  writeFileSync(join(out, 'report.md'), lines.join('\n'))
}
