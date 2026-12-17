// Only maintainers regenerating an evaluation split need the source sample.
import {readFileSync, mkdirSync, writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest, normalize} from '../lib/reader-exclusions.mjs'
const raw = readFileSync(process.argv[2])
const sample = JSON.parse(gunzipSync(raw))
if(!sample.length || sample.some(x=>!x.text || typeof x.text!=='string')) throw Error('Expected a non-empty syntax sample')
const exact = new Set(sample.map(x=>x.text))
const normalized = new Set([...exact].map(normalize))
const body = [...exact].map(t=>digest(t)+' '+digest(normalize(t))).sort().join('\n')+'\n'
const root = new URL('../models/exclusions/',import.meta.url)
mkdirSync(root,{recursive:true})
writeFileSync(new URL('fresh-f.sha256',root),body)
writeFileSync(new URL('manifest.json',root),JSON.stringify({sample:'2026-11-28-syntax-benchmark-fresh-f',
  source:digest(raw),rows:sample.length,exact:exact.size,normalized:normalized.size,sha256:digest(body)},null,2)+'\n')
