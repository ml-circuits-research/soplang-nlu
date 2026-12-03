#!/usr/bin/env node
// Both budgets use the same installed decoder. Cache identical worker requests locally for this pair of calls.
import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
const python = process.env.SOP_NLU_BRAINVSS_PYTHON
const worker = spawn(python,process.argv.slice(2),{stdio:['pipe','pipe','inherit']})
const stop = () => worker.kill()
process.on('exit',stop)
process.on('SIGTERM',()=>{stop();process.exit(143)})
const lines=createInterface({input:worker.stdout})[Symbol.asyncIterator]()
async function response() {
  const line=await lines.next()
  if (line.done) throw Error('BrainVSS decoder exited')
  return JSON.parse(line.value)
}
console.log(JSON.stringify(await response()))
for await (const line of createInterface({input:process.stdin})) {
  const {id,...request}=JSON.parse(line)
  const key=createHash('sha256').update(JSON.stringify(request)).digest('hex')
  const file=join(process.env.OFFICIAL_DECODE_CACHE,key)
  let result
  if (existsSync(file)) result=JSON.parse(readFileSync(file,'utf8'))
  else {
    worker.stdin.write(line+'\n')
    result=await response()
    if (result.id!==id) throw Error('Decoder response mismatch')
    writeFileSync(file+'.part',JSON.stringify(result))
    renameSync(file+'.part',file)
  }
  console.log(JSON.stringify({...result,id}))
}
worker.stdin.end()
