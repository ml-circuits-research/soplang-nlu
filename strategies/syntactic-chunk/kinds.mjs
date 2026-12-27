// kinds.mjs LIST-FOLDER ROUND [ROUND …]: which disputes of the readers always end one way. For the messages that both language
// models have answered, each word:key on which spaCy and rVSS differ is put in a kind: the key, what each says, and the kind of
// the word. Printed: how often both models agree, and with whom. A kind that nearly always goes one way needs no model.
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {KEYS,marksOf} from './marks.mjs'
import {marksOfWires} from './settle.mjs'
import {wordsOf} from '../../lib/syntax.mjs'
const [folder,...rounds]=process.argv.slice(2),lines=f=>readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l))
const said=[new Map(),new Map()]
for(const r of rounds)for(const [n,m] of ['codex-terra','agy-file-hydrogen'].entries())for(const x of lines(join(r,`settled-${m}.jsonl`)))said[n].set(x.text,x.chunks)
const messages=lines(join(folder,'messages.jsonl')),wanted=new Map(messages.map((m,i)=>[i,m]).filter(([,m])=>said.every(s=>s.has(m.text))))
const read=['spacy','rvss'].map(r=>{const out=new Map();for(const f of readdirSync(folder))if(f.startsWith(r+'-')&&f.endsWith('.jsonl'))for(const l of readFileSync(join(folder,f),'utf8').split('\n')){if(!l)continue;const i=+l.match(/"i":(\d+)/)[1];if(wanted.has(i))out.set(i,JSON.parse(l))}return out})
const near={near:true},kinds=new Map(),total={}
// The place of another word means nothing across messages: said as before or after, and what stands there.
const shown=(marks,k,key)=>{const v=marks[k]?.[key];return key!=='verb'?String(v||(v===false?'no':'none')):v<0||v===undefined?'none':(v<k?'before':'after')+' '+(marks[v]?.kind??'?')}
for(const [i,m] of wanted){
  const [s,r]=read.map(x=>x.get(i));if(!s?.sop||!r?.sop)continue
  const a=marksOf(m.text,s,near),b=marksOf(m.text,r,near),[p,q]=said.map(x=>marksOfWires(m.text,x.get(m.text)))
  for(const k of wordsOf(m.text).keys())for(const key of KEYS){
    const [x,y,u,v]=[a,b,p,q].map(z=>z[k]?.[key]??'');if(x===y)continue
    const t=total[key]??={disputes:0,agree:0,spacy:0,rvss:0,other:0};t.disputes++
    const name=[key,shown(a,k,key),shown(b,k,key),key==='kind'||key==='first'?'':a[k]?.kind===b[k]?.kind?a[k]?.kind:a[k]?.kind+'|'+b[k]?.kind,k===0?'at the start':''].join(' / ')
    const c=kinds.get(name)??{name,disputes:0,agree:0,spacy:0,rvss:0,other:0,texts:[]};kinds.set(name,c);c.disputes++
    if(u!==v)continue
    const w=u===x?'spacy':u===y?'rvss':'other';for(const z of [t,c]){z.agree++;z[w]++}
    if(c.texts.length<2)c.texts.push(wordsOf(m.text)[k].value+' in '+m.text.slice(0,60))
  }
}
console.log('messages',wanted.size);console.table(total)
const rows=[...kinds.values()].sort((a,b)=>b.disputes-a.disputes)
for(const c of rows.slice(0,45))console.log(String(c.disputes).padStart(5),(100*c.agree/c.disputes).toFixed(0).padStart(4)+'% agree; of these spaCy',(100*c.spacy/(c.agree||1)).toFixed(0)+'%, rVSS',(100*c.rvss/(c.agree||1)).toFixed(0)+'%, other',(100*c.other/(c.agree||1)).toFixed(0)+'% |',c.name,'|',c.texts[0])
const one=rows.filter(c=>c.agree>=20&&Math.max(c.spacy,c.rvss)/c.agree>=.95),sum=(l,k)=>l.reduce((n,c)=>n+c[k],0)
console.log('kinds that go one way in 95% or more:',one.length,'with',sum(one,'disputes'),'of',sum(rows,'disputes'),'disputes')
