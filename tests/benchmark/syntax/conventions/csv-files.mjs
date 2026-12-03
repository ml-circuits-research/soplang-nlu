import {readdirSync} from 'node:fs'
import {join} from 'node:path'
import {csvCell} from '../lib.mjs'

export function* csvFiles(dir) {
  for (const e of readdirSync(dir, {withFileTypes: true}).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = join(dir, e.name)
    if (e.isDirectory()) yield* csvFiles(p)
    else if (e.name.endsWith('.csv')) yield p
  }
}

// Assemble changed circuit cells with every other byte taken from the original CSV row.
export function replaceCells(raw, updates) {
  let result = '',
    start = 0,
    index = 0,
    quoted = false
  for (let i = 0; i <= raw.length; i++) {
    if (raw[i] === '"') quoted = !quoted
    if (quoted || (i < raw.length && ![',', '\r', '\n'].includes(raw[i]))) continue
    result += updates.has(index) ? csvCell(updates.get(index)) : raw.slice(start, i)
    if (raw[i] !== ',') return result + raw.slice(i)
    result += ','
    index++
    start = i + 1
  }
}
