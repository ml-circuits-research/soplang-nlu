// Node module hook (offline experiment only): every import of strategies/goal-rules/decisions.mjs gets
// decisions-wrap.mjs, which records the candidates of each 'reference' decision with the features the rules computed.
// The goal rules themselves are not changed.  node --import ./hook.mjs extract.mjs ...
import {register} from 'node:module'
register('./resolve.mjs', import.meta.url)
