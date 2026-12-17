// Only these offline experiments require a knowledge catalog. Resolve both
// the engine and the validator against the same explicit, materialized view.
import {knowledgeRoot} from '../lib/knowledge-dir.mjs'
import {existsSync} from 'node:fs'
import {join} from 'node:path'

export function experimentKnowledge(location=process.env.SOP_KNOWLEDGE_DIR){
  const root=knowledgeRoot(location)
  if(!root || !existsSync(join(root,'tools/sopworld/sopworld.mjs')) || !existsSync(join(root,'docs/worlds/index.json')))
    throw Error('Set SOP_KNOWLEDGE_DIR to a WireVM checkout or an assembled knowledge catalog.')
  return root
}
