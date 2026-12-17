// Training exclusion membership only. Keep the actual evaluation prompts outside the distribution.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

export const normalize = text => String(text).toLowerCase().replace(/\s+/gu, ' ').trim()
export const digest = text => createHash('sha256').update(text).digest('hex')
export function exclusionSet(mode) {
  if(!['exact','normalized'].includes(mode)) throw Error('Unknown exclusion rule')
  const file = new URL('../models/exclusions/fresh-f.sha256',import.meta.url)
  const bytes = readFileSync(file)
  const spec = JSON.parse(readFileSync(new URL('./manifest.json',file),'utf8'))
  if(digest(bytes)!==spec.sha256) throw Error('Changed reader exclusions')
  const entries = new Set(bytes.toString('utf8').trim().split('\n').map(row=>row.split(' ')[mode==='exact'?0:1]))
  if(entries.size!==spec[mode]) throw Error('Incomplete reader exclusions')
  return {size: entries.size, has: text => entries.has(digest(mode==='exact'?text:normalize(text)))}
}
