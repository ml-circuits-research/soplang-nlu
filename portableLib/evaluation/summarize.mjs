import {readFile} from 'node:fs/promises'
import {isDeepStrictEqual} from 'node:util'

const report = JSON.parse(await readFile(process.argv[2] ?? '/tmp/portable-heldout.json', 'utf8'))
const count = (rows, test) => rows.filter(test).length
const normalizedError = error => error?.replace(/\b(?:RuntimeError|ValueError|TypeError): /gu, '') ?? null
const syntaxContentMatch = row => row.syntax?.exact === true || Boolean(row.detail?.syntax?.native &&
  isDeepStrictEqual(row.detail.syntax.native.candidates, row.detail.syntax.portable.candidates) &&
  isDeepStrictEqual(row.detail.syntax.native.rejected, row.detail.syntax.portable.rejected))
const goalContentMatch = row => row.goal?.exact || Boolean(row.detail?.goals &&
  isDeepStrictEqual(row.detail.goals.native.goals, row.detail.goals.portable.goals))

function quantile(values, fraction) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const offset = (sorted.length - 1) * fraction
  const lower = Math.floor(offset), upper = Math.ceil(offset)
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (offset - lower)
}

function pairTimes(rows, key) {
  const paired = rows.filter(row => row[key])
  const result = {}
  for (const side of ['native', 'portable']) {
    const sample = paired.map(row => row[key][side])
    result[side] = {median: quantile(sample, 0.5), p95: quantile(sample, 0.95)}
  }
  result.medianRatio = quantile(paired.map(row => row[key].portable / row[key].native), 0.5)
  return result
}

for (const [name, rows] of Object.entries(report.results)) {
  console.log('\n' + name)
  const groups = new Map(Object.keys(report.metadata.strata).map(stratum => [stratum, rows.filter(row =>
    row.type === 'syntax' && row.stratum === stratum)]))
  groups.set('Contextual', rows.filter(row => row.type === 'context'))
  for (const [stratum, group] of groups) {
    console.log(JSON.stringify({
      stratum, n: group.length,
      syntaxExact: count(group, row => row.syntax?.exact),
      syntaxContentExact: count(group, syntaxContentMatch),
      syntaxCanonical: count(group, row => row.syntax?.canonical),
      syntaxFirst: count(group, row => row.syntax?.first),
      syntaxFailures: {
        native: count(group, row => row.syntax && !row.syntax.nativeCandidates),
        portable: count(group, row => row.syntax && !row.syntax.portableCandidates),
      },
      goalExact: count(group, row => row.goal?.exact),
      goalContentExact: count(group, goalContentMatch),
      goalPiecesExact: count(group, row => row.goalPiecesExact),
      goalErrors: {
        native: count(group, row => row.goal?.nativeError),
        portable: count(group, row => row.goal?.portableError),
      },
      emptyGoals: {
        native: count(group, row => row.goal && !row.goal.nativeCount),
        portable: count(group, row => row.goal && !row.goal.portableCount),
      },
      syntaxMs: pairTimes(group, 'syntaxMs'),
      goalsMs: pairTimes(group, 'goalsMs'),
    }))
  }
  const kernelMismatches = rows.filter(row => row.goal?.exact === false)
  for (const row of rows.filter(row => row.syntax?.exact === false || row.goal?.exact === false)) {
    console.log(JSON.stringify({
      id: row.id, words: row.words, syntax: row.syntax?.exact, canonical: row.syntax?.canonical,
      goal: row.goal?.exact, pieces: row.goalPiecesExact,
      syntaxContent: syntaxContentMatch(row), goalContent: goalContentMatch(row),
      normalizedErrorsMatch: normalizedError(row.syntax?.nativeError) === normalizedError(row.syntax?.portableError) &&
        normalizedError(row.goal?.nativeError) === normalizedError(row.goal?.portableError),
      replayFromNativeExact: row.goal?.replayFromNativeExact,
      nativeError: row.syntax?.nativeError ?? row.goal?.nativeError,
      portableError: row.syntax?.portableError ?? row.goal?.portableError,
    }))
  }
  console.log(JSON.stringify({
    cases: rows.length,
    goalDisagreements: kernelMismatches.length,
    isolatedToReader: count(kernelMismatches, row => row.goal?.replayFromNativeExact === true),
    syntaxMs: pairTimes(rows, 'syntaxMs'),
    goalsMs: pairTimes(rows, 'goalsMs'),
  }))
}
