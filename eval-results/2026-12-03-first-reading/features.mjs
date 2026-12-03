import {createInterface} from 'node:readline'
import {featuresOf, candidatePool, starInputs, readingIndices} from '../../strategies/brainvss/readings.mjs'

for await (const line of createInterface({input: process.stdin})) {
  const {id, text, greedy, nbest, gold, peer} = JSON.parse(line)
  const {candidates: pool} = candidatePool(text, greedy, nbest)
  const candidates = featuresOf(pool, peer)
  if (gold !== undefined) candidates.forEach((c, i) => { c.right = pool[i].core === gold })
  console.log(JSON.stringify({id, text, candidates, published: readingIndices(pool, 0),
    stars: starInputs(text, pool)}))
}
