// Convert the trusted research checkpoint at build time. The browser reads only
// a vocabulary, configuration and little-endian numeric tensors.
import {execFileSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {localData} from '../../../lib/local-paths.mjs'
const dist = new URL('../../dist/', import.meta.url)
mkdirSync(dist, {recursive:true})
const checkpoint = join(process.env.SOP_NLU_BRAINVSS_MODEL || localData('brainvss','model','current'), 'model.pt')
execFileSync(process.env.SOP_NLU_BRAINVSS_PYTHON || 'python3', [new URL('../../../tools/portable-build/brainvss.py', import.meta.url).pathname, checkpoint, new URL('brainvss.zip', dist).pathname], {stdio:'inherit'})
