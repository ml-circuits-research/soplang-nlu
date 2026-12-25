// Inference counterpart of ctxrole/tagger.py and syntactic-segmenter/segmenter.py.
import {add,concat,dot,dots,halfRound,linear,mix,plusInto,softmax,vector,zeros} from './math.mjs';
const crc = Uint32Array.from({length:256}, (_, value) => {
  for(let bit=0;bit<8;bit++) value=(value>>>1)^((value&1)?0xedb88320:0);
  return value>>>0;
});
function grams(word){
  const chars=Array.from(word), padded=['<',...chars,'>'], parts=new Set();
  for(const size of [3,4,5])for(let i=0;i<=padded.length-size;i++)parts.add(padded.slice(i,i+size).join(''));
  for(let n=1;n<=3;n++)parts.add('P:'+chars.slice(0,n).join(''));
  for(let n=1;n<=4;n++)parts.add('S:'+chars.slice(-n).join(''));
  return [...new Set(Array.from(parts,part=>{
    let hash=0xffffffff;
    for(const byte of new TextEncoder().encode(part))hash=(hash>>>8)^crc[(hash^byte)&255];
    return ((hash^0xffffffff)>>>0)%20011;
  }))].sort((a,b)=>a-b);
}
function shape(w){
  if(/\p{Nd}/u.test(w))return /^[\p{Nd}.,]+$/u.test(w)?1:2;
  if(!/\p{L}/u.test(w))return 3;
  const isUpper=s=>/\p{Lu}/u.test(s)&&s===s.toUpperCase(),isLower=s=>/\p{Ll}/u.test(s)&&s===s.toLowerCase();
  if(isUpper(w)&&w.length>1)return 4;
  if(isUpper(Array.from(w)[0]))return w.length===1||isLower(w.slice(1))?5:6;
  return isLower(w)?7:0;
}
function normalize(x,weight,bias){
  const mean=x.reduce((a,b)=>a+b,0)/x.length, variance=x.reduce((a,b)=>a+(b-mean)**2,0)/x.length;
  return x.map((v,i)=>(v-mean)/Math.sqrt(variance+1e-5)*weight[i]+bias[i]);
}
// GELU with the erf approximation of Abramowitz and Stegun, 7.1.26.
function gelu(x){
  const a=Math.abs(x)/Math.SQRT2,t=1/(1+0.3275911*a);
  const erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-a*a);
  return 0.5*x*(1+Math.sign(x)*erf);
}
export function transformer(hidden,t,prefix,{d,layers,heads:count}){
  const width=d/count;
  const norm=(x,k)=>normalize(x,t[k+'.weight'],t[k+'.bias']);
  for(let layer=0;layer<layers;layer++){
    const key=prefix+'enc.layers.'+layer+'.';
    const projections=hidden.map(x=>{
      const h=norm(x,key+'norm1');
      const matrix=t[key+'self_attn.in_proj_weight'],bias=t[key+'self_attn.in_proj_bias'];
      const products=dots(h,matrix);
      return vector(matrix.length,i=>products[i]+bias[i]);
    });
    // The keys and values of every head, cut once for all the words that look at them.
    const cut=(start,head)=>projections.map(r=>r.subarray(start+head*width,start+(head+1)*width));
    const keys=Array.from({length:count},(_,head)=>cut(d,head)),values=Array.from({length:count},(_,head)=>cut(2*d,head));
    hidden=hidden.map((x,i)=>{
      const y=zeros(d);
      for(let head=0;head<count;head++){
        const offset=head*width,q=projections[i].subarray(offset,offset+width);
        const products=dots(q,keys[head]);
        const weights=softmax(vector(hidden.length,j=>products[j]/Math.sqrt(width)));
        y.set(mix(weights,values[head]),offset);
      }
      const h=add(x,linear(y,t,key+'self_attn.out_proj'));
      return add(h,linear(linear(norm(h,key+'norm2'),t,key+'linear1').map(gelu),t,key+'linear2'));
    });
  }
  return hidden.map(x=>norm(x,prefix+'norm'));
}
const indices=new WeakMap();
export function encodeSegment(words,gaps,t,meta){
  if(!indices.has(meta))indices.set(meta,[meta.words,meta.gaps].map(xs=>new Map(xs.map((x,i)=>[x,i]))));
  const [wi,gi]=indices.get(meta),{d}=meta.cfg;
  const emb=(name,i)=>t['seg.'+name+'.weight'][i];
  const hidden=words.map((word,i)=>{
    const lw=word.toLowerCase(), ids=grams(lw);
    const x=add(emb('word',wi.get(lw)??1),emb('shape',shape(word)));
    const g=zeros(d);for(const id of ids)plusInto(g,emb('grams',id));
    plusInto(x,g,1/ids.length);
    plusInto(x,emb('gb',gi.get(gaps[i])??1));plusInto(x,emb('ga',gi.get(gaps[i+1])??1));
    return plusInto(x,emb('pos',Math.min(i,255)));
  });
  return transformer(hidden,t,'seg.',meta.cfg);
}
const channel = (tags, starts, width) => {
  const crole=tags.map((row,i)=>concat(softmax(row),[softmax(starts[i])[1]]).map(halfRound));
  crole.push(zeros(width));
  return crole;
};
export function segmentRoles(words,gaps,t,meta){
  const hidden=encodeSegment(words,gaps,t,meta);
  return channel(hidden.map(x=>linear(x,t,'seg.tag')),hidden.map(x=>linear(x,t,'seg.start')),meta.tags.length+1);
}
export function segmentChannel(words,gaps,t,meta){
  const hidden=encodeSegment(words,gaps,t,meta);
  const heads={};
  for(const key of ['tag','start','np','slot','role','kind'])if(t['seg.'+key+'.weight'])heads[key]=hidden.map(x=>linear(x,t,'seg.'+key));
  if(t['seg.ptr.weight']){
    const projected=hidden.map(x=>linear(x,t,'seg.ptr')),w=t['seg.none'].length;
    for(const [i,name] of ['anchor','attach','tf','tt'].entries()){
      heads[name]=projected.map((p,at)=>{
        const q=p.subarray(i*2*w,(i*2+1)*w);
        const row=vector(words.length,j=>name==='anchor'&&j>at?-1e4:dot(q,projected[j].subarray((i*2+1)*w,(i*2+2)*w))/Math.sqrt(w));
        return name==='attach'?concat([dot(q,t['seg.none'])/Math.sqrt(w)],row):row;
      });
    }
  }
  const crole=channel(heads.tag,heads.start,meta.tags.length+1);
  return {heads,crole,hidden};
}
