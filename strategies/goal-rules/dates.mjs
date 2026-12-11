// Calendar dates (meaning conservation B12, 2026-12-11; docs/semantic-goal/form.md, settled case 38): a date said in the
// text is one wire with the head word "date" and the parts of an ISO 8601 calendar date the text gives, as whole
// numbers: `year`, `month`, `day`. Only the parts said are written, so the precision stays ("2020" is a year, "January
// 2020" a month, "2020-01-01" a day). A date that does not exist ("2023-02-30") is kept as written, as the name of a date
// to be found (a query wire), never turned into another day. The month names are the calendar's own (Intl, the locale
// data of the runtime), not a word list of the rules. Before, "2020-01-01" was read as the subtraction 2020 - 1 - 1.
import {node, put} from './decisions.mjs'

const ISO = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/u
/** The parts of an ISO 8601 calendar date written as one token ("2020-01-01", "2020-01"): {year, month, day?} or null. */
export function isoDate(text) {
  const m = ISO.exec(String(text ?? '').trim())
  return m ? {year: Number(m[1]), month: Number(m[2]), ...(m[3] ? {day: Number(m[3])} : {})} : null
}
/** Whether the parts name a day, month or year that exists (2024-02-29 does, 2023-02-29 and 2023-02-30 do not). */
export function dateExists({year, month, day}) {
  if (month !== undefined && (month < 1 || month > 12)) return false
  if (day === undefined) return true
  const d = new Date(Date.UTC(year ?? 2000, (month ?? 1) - 1, day))
  return day >= 1 && d.getUTCMonth() === (month ?? 1) - 1 && d.getUTCDate() === day
}

const MONTHS = new Map()
for (let m = 0; m < 12; m++) for (const style of ['long', 'short']) {
  const name = new Intl.DateTimeFormat('en', {month: style, timeZone: 'UTC'}).format(new Date(Date.UTC(2000, m, 15))).toLowerCase()
  MONTHS.set(name, m + 1); MONTHS.set(name.replace(/\.$/u, ''), m + 1)
}
/** The number of a month name ("January", "Jan", "jan."): 1-12, or null. */
export const monthOf = word => MONTHS.get(String(word ?? '').toLowerCase().replace(/\.$/u, '')) ?? null
/** A year said as a number alone, in the range the rules read as a year (as the linking tables do: 1000-2099). */
export const yearLike = v => Number.isInteger(v) && v >= 1000 && v <= 2099

/** The wire of a date: parts said as year/month/day; a date that does not exist is kept as written (query, name). */
export function dateNode(parts, written, extra = {}) {
  if (!dateExists(parts)) {
    const n = node('thing', {sign: 'known', concept: 'date', ...extra})
    n.names.push(written)
    return n
  }
  const n = node('thing', {type: 'info', sign: 'new', concept: 'date', ...extra})
  for (const key of ['year', 'month', 'day']) if (parts[key] !== undefined) put(n, key, {num: parts[key]})
  return n
}
