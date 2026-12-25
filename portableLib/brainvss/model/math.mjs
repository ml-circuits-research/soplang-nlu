// Complex vectors use interleaved real and imaginary components.
import {matrixKernel} from './matrix.mjs';
const frozenMatrices = new WeakMap();
export function registerMatrices(tables) {
  const compile = matrixKernel();
  function visit(rows) {
    if (!Array.isArray(rows)) return;
    if (rows[0] instanceof Float32Array) {
      if (rows.length * rows[0].length >= 1024) frozenMatrices.set(rows, {compile});
    } else rows.forEach(visit);
  }
  Object.values(tables).forEach(visit);
}
export const zeros = n => new Float32Array(n);
export const vector = (n, fn) => {const out=zeros(n);for(let i=0;i<n;i++)out[i]=fn(i);return out};
export const oneHot = (n, index) => vector(n, i => Number(i === index));
export function dot(a,b) {
  let sum=0;
  for(let i=0;i<a.length;i++) sum += a[i]*b[i];
  return sum;
}
// The products of one vector with every row, four rows side by side. Each keeps the order of its own additions, so
// every value is the one that dot gives.
export function dots(a,rows) {
  const out=new Array(rows.length);
  let row=0;
  for(;row+4<=rows.length;row+=4){
    const r0=rows[row],r1=rows[row+1],r2=rows[row+2],r3=rows[row+3];
    let s0=0,s1=0,s2=0,s3=0;
    for(let i=0;i<a.length;i++){const v=a[i];s0+=v*r0[i];s1+=v*r1[i];s2+=v*r2[i];s3+=v*r3[i]}
    out[row]=s0;out[row+1]=s1;out[row+2]=s2;out[row+3]=s3;
  }
  for(;row<rows.length;row++)out[row]=dot(a,rows[row]);
  return out;
}
export function mix(weights, rows) {
  const frozen=frozenMatrices.get(rows);
  if(frozen){
    frozen.mix ??= frozen.compile(rows,true);
    return frozen.mix(weights);
  }
  const out=zeros(rows[0].length);
  for(let j=0;j<weights.length;j++){
    const w=weights[j], row=rows[j];
    if(w) for(let i=0;i<out.length;i++) out[i] += w*row[i];
  }
  return out;
}
export function scores(x,rows,scale=1) {
  const frozen=frozenMatrices.get(rows);
  if(!frozen)return vector(rows.length,i=>dot(x,rows[i])*scale);
  frozen.scores ??= frozen.compile(rows);
  const v=frozen.scores(x);
  if(scale!==1)for(let i=0;i<v.length;i++)v[i]*=scale;
  return v;
}
export const add=(a,b)=>plusInto(a.slice(),b);
export function plusInto(a,b,scale=1){for(let i=0;i<a.length;i++)a[i]+=b[i]*scale;return a}
export function product(a,b){const out=zeros(a.length);for(let i=0;i<a.length;i+=2){
  out[i]=a[i]*b[i]-a[i+1]*b[i+1];out[i+1]=a[i]*b[i+1]+a[i+1]*b[i];
}return out}
export const conjugate=a=>a.map((v,i)=>i%2?-v:v);
export function unit(a){const r=zeros(a.length);for(let i=0;i<a.length;i+=2){
  const scale=1/Math.max(1e-6,Math.sqrt(a[i]*a[i]+a[i+1]*a[i+1]));
  r[i]=a[i]*scale;r[i+1]=a[i+1]*scale;
}return r}
export const permute=(a,p)=>vector(2*p.length,i=>a[2*p[i>>1]+(i%2)]);
export function polar(a){const out=zeros(2*a.length);for(let i=0;i<a.length;i++){out[2*i]=Math.cos(a[i]);out[2*i+1]=Math.sin(a[i])}return out}
export function softmax(x,log=false){const max=Math.max(...x);const v=x.map(k=>Math.exp(k-max));
  const sum=v.reduce((a,b)=>a+b,0);
  return log?x.map(k=>k-max-Math.log(sum)):v.map(k=>k/sum);
}
export function linear(x,t,key){return add(scores(x,t[key+'.weight']),t[key+'.bias'])}
export function concat(...xs){const out=zeros(xs.reduce((n,x)=>n+x.length,0));let i=0;for(const x of xs){out.set(x,i);i+=x.length}return out}
const half=new DataView(new ArrayBuffer(4));
export function halfRound(x){
  // The reference stores posterior probabilities in binary16.
  if(x===0)return 0;
  half.setFloat32(0,x);const bits=half.getUint32(0),exp=((bits>>>23)&255)-127;
  const step=2**Math.max(-24,exp-10),v=x/step,lo=Math.floor(v);
  return (v-lo===0.5?lo+(lo%2):Math.round(v))*step;
}
