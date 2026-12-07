// The installed lexicon (SOP_NLU_LOCAL_DATA/lexicon, lib/lexicon.mjs) is a generated copy of webmeet-dataset/lexicon/,
// the source of truth (`npm run lexicon:sync`, tools/lexicon-sync.mjs; docs/models/README.md).
//   1. The copy equals the dataset's tables, file by file (skipped, with the reason, when either is missing).
//   2. Information, never a failure: the frequent lower-case words of the dataset's texts that no table knows
//      (tools/lexicon-gaps.mjs), mostly function words the grammar tables may lack, informal spellings and typos.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {LEXICON} from '../lib/lexicon.mjs'
import {LEXICON_SOURCE, lexiconDiff} from '../tools/lexicon-sync.mjs'

const haveSource = existsSync(LEXICON_SOURCE), haveCopy = existsSync(join(LEXICON, 'manifest.json'))
const why = !haveSource ? `no dataset lexicon at ${LEXICON_SOURCE} (webmeet-dataset beside soplang-nlu)`
  : !haveCopy ? `no installed lexicon at ${LEXICON}: run npm run lexicon:sync` : false

test('the installed lexicon equals webmeet-dataset/lexicon (run npm run lexicon:sync after a change)', {skip: why}, () => {
  const diff = lexiconDiff()
  assert.deepEqual(diff, {missing: [], extra: [], changed: []},
    `the installed copy ${LEXICON} differs from ${LEXICON_SOURCE}: run npm run lexicon:sync`)
})

test('report: frequent words of the dataset texts that the lexicon does not know (information)', {skip: why}, async t => {
  const {lexiconGaps} = await import('../tools/lexicon-gaps.mjs')
  const {texts, words, top} = await lexiconGaps({top: 40, perSource: 2})
  assert.ok(texts > 1000, 'the sample of dataset texts was read')
  t.diagnostic(`${texts} texts, ${words} distinct lower-case words; unknown to the lexicon, most frequent first: ` +
    top.map(([w, n]) => `${w} ${n}`).join(', '))
})
