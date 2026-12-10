// Port of E1.route and the stack, coordination and star-read gates.
import {add,concat,conjugate,dot,linear,mix,oneHot,permute,plusInto,polar,product,scores,softmax,unit,vector,zeros} from './math.mjs';

import {matrixKernel} from './matrix.mjs';
const modelKernels=new WeakMap();
function compileMemories(t){
  const compile=matrixKernel(),ops={};
  for(const name of ['A','B','Lm','G1','G2','G3','G4','G5','G6'])ops[name]={keys:compile(t[name+'.Q']),values:compile(t[name+'.V'],true)};
  return ops;
}
export function createScorer(t,cfg,z){
  if(!modelKernels.has(t))modelKernels.set(t,compileMemories(t));
  const kernels=modelKernels.get(t);
  const sqrt=Math.sqrt(cfg.D),zero=zeros(2*cfg.D),zeroPi=zeros(t.KC.length),twConj=conjugate(t.T[4]);
  const bind=(...values)=>values.reduce(product);
  // Adjacent hypotheses often ask the same association memory about the same
  // complex star. Verify all bits before reusing its response. Each message
  // owns its bounded cache, including the computed gate logits.
  const cache=new Map();
  function memory(name,q,gate=false){
    const bits=new Uint32Array(q.buffer,q.byteOffset,q.length);
    let hash=0;
    for(let i=0;i<bits.length;i+=61) hash=Math.imul(hash^bits[i],16777619);
    const key=name+hash, hit=cache.get(key);
    if(hit){
      let same=true;
      for(let i=0;i<bits.length;i++)if(bits[i]!==hit.bits[i]){same=false;break}
      if(same)return hit.result;
    }
    const weights=softmax(kernels[name].keys(q).map(v=>v*t[name+'.beta']/sqrt));
    const v=kernels[name].values(weights);
    const result=gate?v:unit(v);
    if(cache.size>=2048)cache.delete(cache.keys().next().value);
    cache.set(key,{bits,result});
    return result;
  }
  function route(c){
    const type=t.TX[c.xt],q=permute(c.ks,t.qperm),pos=z(c.dpos);
    const q1=bind(type,c.ko,q,pos),q2=bind(type,c.kprev,q,z(c.dprev));
    const beacon=add(t.b[c.xt],mix(softmax(scores(product(type,pos),t.QB,t.beta_b/sqrt)),t.VB));
    const drawings=[memory('A',q1),product(memory('B',q2),c.Rprev),
      polar(add(add(c.pathpre,mix(c.pis,t.thP)),mix(c.piYs,t.thPC))),
      c.claimed?memory('Lm',q1):zero,mix(beacon.map((v,i)=>v*Number(c.empty[i])),t.R)];
    if(cfg.beacon_phase)drawings[4]=unit(drawings[4]);
    const weights=softmax(linear(concat(c.pis,c.piYs,oneHot(5,c.xt),oneHot(5,c.st)),t,'g'));
    const addr=mix(weights,drawings);
    if(c.wl0){
      plusInto(addr,product(t.UL[0][c.xt],c.wl0));
      plusInto(addr,product(t.UL[1][c.xt],permute(c.wl1,t.rho[5])));
    }
    const logits=scores(unit(addr),t.R,t.beta/sqrt);
    if(c.lw0!==undefined){
      for(let i=0;i<9;i++)logits[i]+=(c.lw0<=cfg.lex_rows?t.TL[0][c.lw0][i]:0)+t.TL[1][c.lw1][i];
    }
    if(c.cr0){
      const ev=add(mix(c.cr0,t.TRK[0]),mix(c.cr1,t.TRK[1]));
      for(let i=0;i<9;i++)logits[i]+=ev[i];
    }
    return {drawings,lp:softmax(logits.map((v,i)=>c.allowed[i]?v:-1e9),true),q1,q2,q,type};
  }
  function summary(xt,op,last,child,empty,depth){
    if(xt===5)return zero;
    const parts=[t.TX6[xt],op,last,child,unit(mix(empty,t.R))];
    let sum=zeros(zero.length);
    for(let i=0;i<parts.length;i++)plusInto(sum,product(parts[i],t.ROLE[i]));
    return product(unit(sum),t.DEPTH[depth]);
  }
  function votes(c,raw){
    const features=[];
    for(const suffix of ['','_H']){
      const xt=c['xt'+suffix];
      for(const st of [4,0,1,3]){
        const mask=xt===5?[]:t.dom[xt].map((v,i)=>v*(st===4?t.wkey:t.comp[st])[i]);
        if(!mask.some(Boolean)){features.push(0,0,0,0,0,0,0);continue;}
        const record={xt,st,allowed:mask,claimed:0,ks:product(t.T[st],raw),pis:c.pis,piYs:zeroPi};
        for(const k of ['ko','kprev','Rprev','dpos','dprev','pathpre','empty'])record[k]=c[k+suffix];
        const {drawings,lp}=route(record),top=lp.slice().sort().reverse();
        features.push(top[0]/5,Math.min(10,top[0]-top[1])/5);
        for(const drawing of drawings){
          let max=-1;for(let j=0;j<mask.length;j++)if(mask[j])max=Math.max(max,dot(drawing,t.R[j])/sqrt);
          features.push(max);
        }
      }
    }
    return linear(Float32Array.from(features),t,'gs');
  }
  function evaluate(c){
    const {lp,q1,q2,q,type}=route(c);
    const clip=v=>Math.min(12,Math.max(-12,v))/12;
    const input=concat(c.pis,c.piYs,c.picur,oneHot(5,c.xt),oneHot(5,c.st),c.empty,
      oneHot(4,Math.min(3,c.nheld)),oneHot(8,Math.min(7,c.rank)),[clip(c.dpos),clip(c.dprev)]);
    const gates=add(memory('G1',q1,true),memory('G2',q2,true));plusInto(gates,linear(input,t,'gl'));
    const raw=product(c.ks,twConj);
    if(c.gate){
      const wire=summary(c.xt,c.ko,c.kprev,c.child_X,c.empty,0);
      plusInto(wire,summary(c.xt_H,c.ko_H,c.kprev_H,c.child_H,c.empty_H,1));
      plusInto(wire,summary(c.xt_A,c.ko_A,c.last_A,c.child_A,c.empty_A,2));
      plusInto(gates,memory('G3',product(unit(wire),q),true));
      plusInto(gates,memory('G4',bind(type,q,permute(c.kn1,t.rho[5])),true));
      plusInto(gates,memory('G5',bind(type,q,permute(c.kn2,t.rho[6])),true));
      plusInto(gates,votes(c,raw));
      const sx=product(c.star_X,type);
      const stars=[sx,product(sx,q),bind(c.star_H,t.TX6[c.xt_H],q),product(c.child_X,q)];
      plusInto(gates,vector(gates.length,i=>stars.reduce((s,v,j)=>s+dot(v,t.SW[i][j]),0)/sqrt));
    }
    if(c.coordrec){
      const pair=bind(c.isgather?c.ks:c.lcks_X,permute(c.isgather?c.kcur:raw,t.qperm),permute(c.kn1,t.rho[5]));
      plusInto(gates,memory('G6',pair,true));
    }
    return [lp,gates];
  }
  return contexts=>{
    const rows=contexts.map(evaluate);
    return [rows.map(x=>x[0]),rows.map(x=>x[1])];
  };
}
