// Run in a clean checkout after installing the locked portable dependencies.
// No neural reader or local model export is required.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {resolve} from 'node:path'

const run=promisify(execFile)
const here=import.meta.dirname
const root=resolve(here,'..')
async function compile(cwd,script){
  const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>
    !name.startsWith('SOP_GOAL_')&&!name.startsWith('SOP_NLU_')))
  await run(process.execPath,[script,'--bundle-only'],{cwd,env})
  return createHash('sha256').update(await readFile(resolve(here,'dist/soplang-nlu.mjs'))).digest('hex')
}
test('the portable reader is independent of the caller working directory',async()=>{
  const fromRoot=await compile(root,'portableLib/build.mjs')
  const fromPackage=await compile(here,'build.mjs')
  assert.equal(fromPackage,fromRoot)
  console.log('Portable reader SHA-256',fromRoot)
})
