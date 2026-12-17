import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest,exclusionSet,normalize} from '../lib/reader-exclusions.mjs'

test('reader split has exact and whitespace-normalized exclusion keys without a runs directory',()=>{
  const spec=JSON.parse(readFileSync(new URL('../models/exclusions/manifest.json',import.meta.url),'utf8'))
  const exact=exclusionSet('exact'), normalized=exclusionSet('normalized')
  assert.equal(spec.rows,2592)
  assert.equal(exact.size,spec.exact)
  assert.equal(normalized.size,spec.normalized)
  assert.equal(normalized.has('not a training example '+spec.sha256),false)
  if(process.env.FRESH_F_SAMPLE){
    const bytes=readFileSync(process.env.FRESH_F_SAMPLE)
    assert.equal(digest(bytes),spec.source)
    const rows=JSON.parse(gunzipSync(bytes))
    assert.equal(new Set(rows.map(x=>x.text)).size,exact.size)
    assert.equal(new Set(rows.map(x=>normalize(x.text))).size,normalized.size)
    for(const {text} of rows){
      assert(exact.has(text))
      assert(normalized.has(' '+text.replace(/\s/gu,'  ')+' '))
    }
  }
})
