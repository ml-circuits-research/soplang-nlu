// Generate the audit narrative and the complete qualifying-cluster table from the
// frozen pre-edit votes, sample differences and verified cell plan.
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {wordsOf} from '../../../../lib/syntax.mjs'
import {specificNames as N} from './probe-specific.mjs'
import {taggedName} from './name-context.mjs'
import {choose, named, quoted} from './probe-repair.mjs'

const [out] = process.argv.slice(2),
  read = (n) => readFileSync(join(out, n), 'utf8')
const json = (n) => JSON.parse(read(n)),
  lines = (n) => read(n).trim().split('\n').filter(Boolean).map(JSON.parse)
const stats = json('probe-stats.json'),
  counts = json('training-counts.json'),
  policy = json('policy.json')
const diffs = lines('diffs.jsonl'),
  byId = new Map(diffs.map((d) => [d.index, d])),
  plan = lines('plan.jsonl'),
  retained = lines('retained.jsonl')
const groups = Object.entries(json('clusters.json'))
  .filter(([, c]) => c.occurrences >= 15)
  .sort((a, b) => b[1].occurrences - a[1].occurrences || a[0].localeCompare(b[0]))
const qualifying = new Set(groups.map(([k]) => k)),
  split = (row) => (row.file.startsWith('syntax/eval/') ? 'nlu' : 'syntactic'),   // syntax/eval/nlu or syntax/train
  rowId = (row) => row.file + '#' + row.r
const fmt = (n) => n.toLocaleString('en-US'),
  pct = (n, d) => ((100 * n) / d).toFixed(2) + '%',
  esc = (s) =>
    String(s)
      .replace(/\s*\|\s*/gu, ' / ')
      .replaceAll('\n', ' ')
      .replaceAll('<', '&lt;')
const unique = (rows) => new Set(rows.map(rowId)).size
const rowsFor = (name, splitName) =>
  unique(plan.filter((p) => split(p) === splitName && p.edits.some((e) => e.name === name)))
const report = [],
  add = (...s) => report.push(...s, '')
const table = (headers, rows) =>
  add(
    '| ' + headers.join(' | ') + ' |',
    '|' + headers.map(() => '---').join('|') + '|',
    ...rows.map((r) => '| ' + r.map(esc).join(' | ') + ' |')
  )
const mismatch = stats.training - stats.exact,
  classified = diffs.filter((d) => d.disagreements.some((x) => qualifying.has(x.name))).length
const flagOnly = diffs.filter(
  (d) => !d.error && [...d.goldOnly, ...d.firstOnly].every((f) => f.includes(' attachment '))
).length
const stable = new Set(
  Object.entries(policy)
    .filter(([, p]) => p.active)
    .map(([k]) => k)
)
const greetings = new Set([
  N.fullGreeting,
  N.greeting,
  'Opening greeting + assistant',
  'Comma-delimited opening greeting to assistant',
  'Detached greeting + assistant on the greeting clause'
])
const properNames = new Set([
  taggedName,
  N.city,
  named,
  'Two-word capitalized nominal',
  'Two-word geographical name in one nominal'
])
function issue(name) {
  if (name.startsWith('Attachment flag') || name.includes(' | flag at '))
    return 'Several governors may be grammatical. Decide when the selected attachment also needs an explicit uncertainty flag.'
  if (name.startsWith('Marked relation from') || name.startsWith('Object nominal +'))
    return 'The PP can describe an object or modify its clause. Selecting the governor changes scope.'
  if (name.startsWith('Marked relation to'))
    return 'The preposition can introduce one nominal, a clause, or an entire coordination.'
  if (name.includes('Consecutive predicates'))
    return 'Coordination, subordination and independent statements require different links.'
  if (name.startsWith('Discourse owner') || name.startsWith('Detached opening listener'))
    return 'An interjection can stand alone or accompany a clause. Inspect utterance boundaries and other references.'
  if (name.startsWith('Nominal links') || name.includes('governing clause form'))
    return 'Arguments, modifiers and their clauses have different grammatical functions.'
  if (name.startsWith('Verb subject'))
    return 'Overt, shared and implicit subjects differ. Identify the controller before assigning a subject.'
  if (name.startsWith('Clause form')) return 'Commands, questions and dependent predicates can follow the same word.'
  if (name.startsWith('Conjunct kinds') || name.endsWith(' | and'))
    return 'The words may coordinate predicates, coordinate names or continue a preceding sentence.'
  if (name.includes('capitalized') || name.includes('proper name'))
    return 'Capitalization can cover a name, a rank plus identifier, or words spanning a grammatical boundary.'
  if (name.includes('numeral') || name.includes('numeric identifier'))
    return 'A numeral may identify the preceding item or quantify the next one.'
  if (name.includes('following') || name.includes('Content role'))
    return 'The same neighbouring word can precede a noun, predicate, modifier or another phrase.'
  return 'This word has several grammatical functions. The local label alone leaves the intended reading open.'
}
function verdict(name, g, cluster) {
  if (greetings.has(name) && [...stable].some((n) => [N.fullGreeting, N.greeting].includes(n)))
    return 'Conflict in detached vocatives. See the repair table and retained attachments.'
  if (properNames.has(name) && [...stable].some((n) => [N.city, named, taggedName].includes(n)))
    return 'Conflict for established names. Quoted titles and head-first descriptions receive separate review.'
  const {winner, conflict} = choose(g)
  const n = g.forms[winner].votes
  if (n / g.votes >= 0.95 && !conflict) {
    let agrees = 0,
      reverse = 0
    for (const [pair, b] of Object.entries(cluster.pairs)) {
      const [label, reading] = JSON.parse(pair)
      if (label === winner) agrees += b.count
      if (reading === winner) reverse += b.count
    }
    return (
      'Dominant training form. ' +
      agrees +
      (agrees === 1 ? ' model error' : ' model errors') +
      ' against dominant gold, ' +
      reverse +
      ' predictions of the majority against atypical gold, ' +
      (cluster.occurrences - agrees - reverse) +
      ' other.'
    )
  }
  return 'Owner review. ' + issue(name)
}
add('# Remaining training-label conventions, December 3, 2026')
add(
  'Of ' +
    fmt(stats.training) +
    ' sampled messages used to fit c6, **' +
    fmt(mismatch) +
    ' (' +
    pct(mismatch, stats.training) +
    ') mismatched** the first published reading. ' +
    fmt(stats.exact) +
    ' (' +
    pct(stats.exact, stats.training) +
    ') matched the gold normal-form core. ' +
    stats.noReading +
    ' of the mismatches had no published candidate.'
)
const tr = plan.filter((p) => split(p) === 'syntactic'),
  he = plan.filter((p) => split(p) === 'nlu')
add(
  'The verified plan changed **' +
    fmt(unique(tr)) +
    ' training texts and ' +
    fmt(unique(he)) +
    ' held-out texts** (' +
    fmt(plan.length) +
    ' circuit cells). Training votes alone chose the repairs. ' +
    fmt(flagOnly) +
    ' sample mismatches differed solely in the optional attachment flag. Those need an owner decision about when scope uncertainty should be recorded.'
)
add('## Majority repairs')
const repairRows = []
for (const [name, p] of Object.entries(policy).filter(([, p]) => p.active)) {
  const rest = Object.entries(p.forms)
    .filter(([f]) => f !== p.winner)
    .map(([f, v]) => f + ' ' + fmt(v.votes))
    .join(', ')
  repairRows.push([
    name,
    p.winner +
      ' ' +
      fmt(p.forms[p.winner].votes) +
      ' / ' +
      fmt(p.votes) +
      ' (' +
      pct(p.forms[p.winner].votes, p.votes) +
      ')',
    rest,
    fmt(rowsFor(name, 'syntactic')),
    fmt(rowsFor(name, 'nlu'))
  ])
}
table(
  [
    'Construction',
    'Training majority, occurrences',
    'Other training forms, occurrences',
    'Training rows changed',
    'Held-out rows changed'
  ],
  repairRows
)
add(
  'The repair cohorts are disjoint at each word position. Explicit quotation and naming cues take precedence over the place-name list and the CPU tagger. For other capitalized names the tagger must mark both words as proper nouns and the entire two-word span as one named entity. Rows containing multiple sites can contribute to several construction totals.'
)
const q = policy[quoted]
add(
  'Literal two-word quoted names had a whole head span in ' +
    fmt(q.forms['one head span'].votes) +
    ' of ' +
    fmt(q.votes) +
    ' cases. The split form occurred on ' +
    q.forms['dependent + head'].rows +
    ' texts, below threshold. A named title introduced by a verb such as “called” has its own counts in the repair table.'
)
add(
  'In a greeting followed by a finite request, a private greeting fragment can be folded into that clause if the immediately following word belongs to that clause, its subject or complement, or the endpoint of a relation from it. A vocative nominal with an external grammatical role, a fragment with additional content or links, and a head-first name such as a regnal name need interpretation. ' +
    fmt(retained.reduce((n, r) => n + r.retained.length, 0)) +
    ' minority sites in active repair cohorts were retained. [Retained sites](retained.jsonl)'
)
add('## Constructions for the owner')
const onGov = counts.groups['Object nominal + on + nominal | governor'].forms
const onFlag = counts.groups['Object nominal + on + nominal | flag at clause'].forms
add(
  '- **PP scope and uncertainty.** In “set a reminder for me”, “for me” can describe the reminder or the act of setting it. A fixed marker and endpoint still allow different governors. For “on” after an object and before a nominal, ' +
    fmt(onGov['its clause'].votes) +
    ' relations started at the clause and ' +
    fmt(onGov['object nominal'].votes) +
    ' at the object. Among those starting at the clause, ' +
    fmt(onFlag.ambiguous.votes) +
    ' carried an explicit ambiguity flag and ' +
    fmt(onFlag.absent.votes) +
    ' omitted it.',
  '- **Names and numbers.** Two capitals may be one name, a rank and its suffix, or neighbouring constituents. An identifier after a noun and a count before a unit can have the same spelling. The name repairs require additional evidence. Preserve the internal head of titles such as “Elizabeth II” for adjudication.',
  '- **Clauses and discourse.** A second predicate may share a subject, start another request or occur under the first verb. A greeting followed by a comma differs from an independent acknowledgment or a discourse word linked to another clause. The broad frames mix these readings.'
)
const possessive = json('possessive-review.json')
const myRows = Object.values(possessive.counts).reduce((a, b) => a + b, 0)
const possessiveNominals = Object.entries(possessive.counts)
  .filter(([f]) => f.includes('nominal.dependent + nominal.head'))
  .reduce((n, [, v]) => n + v, 0)
add(
  'The possessive greeting “Hi my assistant,” illustrates the limits of the overall “my” count. In ' +
    fmt(myRows) +
    ' matching training rows, ' +
    fmt(possessiveNominals) +
    ' preserve “my assistant” as a nominal and ' +
    fmt(myRows - possessiveNominals) +
    ' put the words in discourse. This choice preserves or flattens an overt possessive phrase. There were ' +
    Object.values(possessive.paired).reduce((a, b) => a + b, 0) +
    ' local sample disagreements. The owner can decide whether to retain the possessive structure. [Focused counts and examples](possessive-review.json)'
)
const dateCluster = json('clusters.json')['Month + numeric day']
const card = counts.groups[N.date + ' | cardinal'],
  ord = counts.groups[N.date + ' | ordinal']
add(
  'The month followed by a numeric day produced ' +
    dateCluster.occurrences +
    ' sample disagreements, below the 15-occurrence threshold. In isolated dates, ' +
    fmt(card.forms['private unmarked tie'].votes) +
    ' of ' +
    fmt(card.votes) +
    ' cardinal-day occurrences used an unmarked tie (e.g. “March 3”), while ' +
    fmt(ord.forms['dependent + head'].votes) +
    ' of ' +
    fmt(ord.votes) +
    ' ordinal-day occurrences put the day at the head of one nominal (e.g. “March 3rd”). These are separate leads for a future probe.'
)
add('## Sample and census')
add(
  'The sample used the training export distill23s.jsonl, seed 20261203 and proportional largest-remainder quotas over all 26 file-path corpora. It drew ' +
    fmt(stats.drawn) +
    ' distinct messages without replacement. The c6 preparation hash identified ' +
    stats.internalDev +
    ' internal-development messages in that draw. The probe rate and cluster sizes exclude those messages. Three CPU workers used createReader with brainvss, the installed v10-ka-c6-slim checkpoint, greedy-first publication and its default beam fallback. Gold came from circuitOf on the exported moves. [Corpus quotas](strata.json) · [Exact counts by corpus](probe-stats.json)'
)
add(
  'The census read ' +
    fmt(counts.stats.census.files) +
    ' CSVs and all ' +
    fmt(counts.stats.census.rows) +
    ' rows under syntax/train/. Each populated primary circuit supplied observations. ' +
    fmt(counts.stats.census.blank) +
    ' blank primary cells cast no vote. ' +
    counts.stats.census.invalid +
    ' populated primary cells failed normalization. Held-out labels and alternative columns were eligible for the same deterministic corrections after the training vote.'
)
add(
  'Every mismatch has a structural diff of the normalized core facts, including wire kinds, keys, endpoints, forms and placements. Schema word indices join those facts to a per-reading anchor vector with function words named and content words represented by circuit role. For a missing reading all gold facts are recorded. Clusters compare the same feature at the same word index, and graph-conditioned frames must occur in both readings. This prevents a disappearing construction from also counting as a change of its internal form. [Complete diffs](diffs.jsonl)'
)
add(
  fmt(groups.length) +
    ' overlapping clusters reached 15 disagreements. Together they cover ' +
    fmt(classified) +
    ' of ' +
    fmt(mismatch) +
    ' mismatching messages. The remaining ' +
    fmt(mismatch - classified) +
    ' have only rarer differences, differences outside the projections, or no candidate. Each table entry counts occurrences and distinct sample rows. Gold and c6 arrows show the most frequent direction in the cluster, with a local excerpt containing the affected word. Training columns give the two leading forms and the total number of occurrences across all forms. [All directions and sample indices](clusters.json) · [Full census with occurrence and distinct-row counts](training-counts.json)'
)
add(
  'A substantial minority appears on at least 20 distinct training rows and 5% of the matching rows. A repair also needs an absolute majority of training occurrences and interchangeable readings in the stated frame. A dominant-form model departure means c6 disagreed with the prevailing gold representation. Individual rare gold labels can still be grammatical.'
)
const rows = [],
  details = []
for (const [name, c] of groups) {
  const g = counts.groups[name],
    ordered = Object.entries(g.forms).sort((a, b) => b[1].votes - a[1].votes)
  const [p, b] = Object.entries(c.pairs).sort((a, b) => b[1].count - a[1].count)[0],
    [gold, first] = JSON.parse(p)
  const d = byId.get(b.index),
    ws = wordsOf(d.text),
    lo = Math.max(0, b.i - 3),
    hi = Math.min(ws.length - 1, b.i + 3)
  const excerpt =
    d.text.slice(ws[lo].start, ws[b.i].start) + '**' + ws[b.i].text + '**' + d.text.slice(ws[b.i].end, ws[hi].end)
  const top = ordered
    .slice(0, 2)
    .map(([k, v]) => k + ' ' + fmt(v.votes))
    .join(' / ')
  const decision = verdict(name, g, c)
  rows.push([
    name,
    fmt(c.occurrences) + ' / ' + fmt(c.rows),
    '“' + excerpt + '” · ' + gold + ' → ' + first,
    top + ' (total ' + fmt(g.votes) + ')',
    decision
  ])
  for (const [pair, v] of Object.entries(c.pairs)) {
    const [label, reading] = JSON.parse(pair)
    details.push({
      construction: name,
      label,
      reading,
      sampleOccurrences: v.count,
      exampleIndex: v.index,
      wordIndex: v.i,
      trainingGold: g.forms[label] ?? null,
      trainingFirst: g.forms[reading] ?? null,
      trainingRows: g.rows,
      trainingOccurrences: g.votes,
      decision
    })
  }
}
add('## All clusters with at least 15 occurrences')
table(['Construction', 'Sample occurrences / rows', 'Example gold → first reading', 'Whole-training forms', 'Verdict'], rows)
add(
  'Counts for both ends of every observed direction, including forms outside the two leading forms in the table, are in the [direction ledger](directions.jsonl).'
)
add('## Verification')
add(read('verification.md').trim())
writeFileSync(join(out, 'directions.jsonl'), details.map((r) => JSON.stringify(r)).join('\n') + '\n')
writeFileSync(join(out, 'report.md'), report.join('\n'))
