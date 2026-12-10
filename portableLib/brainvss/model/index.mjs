import {loadTables} from './archive.mjs';
import {seeded} from './stars.mjs';
import {segmentChannel} from './segment.mjs';
import {decodeHints} from '../../goals/heads.mjs';
import {kinds} from './kinds.mjs';
import {createScorer} from './route.mjs';
import {registerMatrices,concat,linear,mix,oneHot,permute,plusInto,polar,product,scores,softmax,unit,vector,zeros} from './math.mjs';

export async function openModel({modelURL=new URL('./brainvss.zip',import.meta.url)}={}){
  const {meta,tables:t}=await loadTables(modelURL);
  registerMatrices(t);
  const cfg=meta.args,d=cfg.D,wi=new Map(meta.words.map((w,i)=>[w,i]));
  return {name:'brainVSS c24', async prepare(words,gaps,post){
    const atoms=gaps.map(g=>Array.from(g??'').slice(0,3).join(''));
    const {heads,crole,hidden}=segmentChannel(words,atoms,t,meta.segment);
    const seeds=new Map(),positions=new Map();
    const getStar=(name,dim)=>{if(!seeds.has(name))seeds.set(name,seeded(name,dim));return seeds.get(name)};
    const token=await kinds(words,atoms,post,crole,t,cfg,wi,getStar);
    const z=offset=>{
      if(!positions.has(offset))positions.set(offset,polar(t.phi_s.map(v=>v*offset)));
      return positions.get(offset);
    };
    function terms(members,offset,fromOrigin){
      const sum=zeros(2*d);
      for(const [p,,key,star] of members)
        plusInto(sum,product(product(t.R[key],z(fromOrigin?p-offset:offset-p)),star));
      return sum;
    }
    return {...token,D:d,R:t.R,thT:t.thT,ones:vector(2*d,i=>1-i%2),segmentHeads:heads,crole,hints:meta.hints && decodeHints(hidden,t,meta.hints),
      mwire:cfg.mwire,rp:cfg.rp,parity2:cfg.parity2,starread:true,lexRows:cfg.lex_rows,constKinds:t.KC.length,
      score:createScorer(t,cfg,z),
      star:(members,pos,count)=>product(z(pos),terms(members,0,false)).map(v=>v/Math.sqrt(Math.max(1,count))),
      wireKind({members,origin,type}){
        const rep=permute(unit(terms(members,origin,true)),t.cperm);
        const pi=softmax(scores(rep,t.KC,t.beta_c/d));
        return [pi,product(t.T[type],mix(pi,t.KC)),mix(pi,t.thPC)];
      },
      form({piY,cur,op,empty,type,holder}){
        const x=concat(piY,token.pi[cur],token.pi[op],empty,oneHot(5,type),oneHot(30,holder));
        return softmax(linear(x,t,'fl').map((v,i)=>t.fmask[type][i]?v:-1e9),true);
      }
    };
  }};
}
