// The list of messages that a folder of readings belongs to. A reading names its message by the line number alone, so a list
// that was sorted or filtered since would pair it with another message and nothing would show it. The folder keeps the hash
// of the texts in their order, list.sha256; a list with other texts or another order is refused. The other fields of a line
// (held, copies) may change.
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
export function messagesOf(list,folder){
  const messages=readFileSync(list,'utf8').trimEnd().split('\n').map(l=>JSON.parse(l)),hash=createHash('sha256')
  for(const m of messages)hash.update(JSON.stringify(m.text)+'\n')
  const now=hash.digest('hex'),file=join(folder,'list.sha256')
  if(!existsSync(file))writeFileSync(file,now+'\n')
  else if(readFileSync(file,'utf8').trim()!==now)throw Error(`${list} is not the list that ${folder} was read from: other texts, or another order`)
  return messages
}
