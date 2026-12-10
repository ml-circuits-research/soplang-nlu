import {add,concat,dot,halfRound,mix,permute,plusInto,product,scores,softmax,unit,vector,zeros} from './math.mjs';
import {wordStar} from './stars.mjs';

function attend(pi,t,cfg,pass){
  const H=cfg.kind_attn,dk=cfg.kind_attn_dk, q=pi.map(row=>mix(row,t.KAq[pass])), k=pi.map(row=>mix(row,t.KAk[pass]));
  return q.map((qi,i)=>{
    const parts=[];
    for(let h=0;h<H;h++){
      const logits=vector(k.length,j=>{
        const d=j-i,abs=Math.abs(d);
        const bucket=abs<=8?abs:Math.min(15,9+Math.floor(Math.log2(abs/8)*2));
        return dot(qi.subarray(h*dk,(h+1)*dk),k[j].subarray(h*dk,(h+1)*dk))/Math.sqrt(dk)+t.KAr[pass][h][15+Math.sign(d)*bucket];
      });
      parts.push(mix(softmax(logits),pi));
    }
    return mix(concat(...parts),t.KAo[pass]);
  });
}

export async function kinds(words,gaps,post,crole,t,cfg,wi,getStar){
  const tokens=[...words,'</s>'], d=cfg.D;
  const W=await Promise.all(tokens.map(w=>wordStar(w,d,getStar)));
  const gapStars=await Promise.all(gaps.map(s=>s?getStar('e1:gap:'+s,d):zeros(2*d)));
  const hv=tokens.map((_,i)=>{
    const weights=zeros(t.Hs.length);
    for(const [id,v] of post?.[i]??[])weights[id]=halfRound(v);
    return mix(weights,t.Hs);
  });
  function window(i,term,initial=zeros(2*d)){
    for(let j=0;j<7;j++){
      const at=i+j-3;
      if(at>=0&&at<tokens.length)plusInto(initial,permute(term(at,j),t.rho[j]));
    }
    return unit(initial);
  }
  const lexr=tokens.map(w=>t.lexrow[wi.get(w)]??cfg.lex_rows);
  const logits=tokens.map((w,i)=>{
    const x=permute(gapStars[i],t.rho[2]).map(v=>v*t.lamg[0]);
    if(i+1<gapStars.length)plusInto(x,permute(gapStars[i+1],t.rho[4]),t.lamg[1]);
    const ctx=window(i,(p,j)=>W[p].map((v,k)=>v*t.lam[j]+hv[p][k]*t.lamh[j]),x);
    return add(add(scores(ctx,t.K,t.beta_k/d),mix(crole[i],t.TRC)),t.TK[t.kindrow[wi.get(w)]??cfg.kind_rows]);
  });
  let pi=logits.map(v=>softmax(v));
  for(let pass=0;pass<cfg.kind_attn_passes;pass++){
    const extra=attend(pi,t,cfg,pass);pi=logits.map((v,i)=>softmax(plusInto(v,extra[i])));
  }
  const raw=pi.map(row=>mix(row,t.K));
  const kap=raw.map((row,i)=>{
    const ctx=window(i,(p,j)=>raw[p].map(v=>v*t.lam2[j]));
    return plusInto(row.slice(),mix(softmax(scores(ctx,t.K2,t.beta_k2/d)),t.K2),t.g2);
  });
  return {pi,kap,W,lexr,ksw:kap.map(row=>product(t.T[4],row)),stepw:pi.map(row=>mix(row,t.thP))};
}
