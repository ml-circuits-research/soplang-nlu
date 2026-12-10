// Complex vectors use interleaved real and imaginary components.
export const zeros = n => new Float32Array(n);
export const vector = (n, fn) => Float32Array.from({length:n}, (_, i) => fn(i));
export const oneHot = (n, index) => vector(n, i => Number(i === index));
export function dot(a,b) {
  let sum=0;
  for(let i=0;i<a.length;i++) sum += a[i]*b[i];
  return sum;
}
export function mix(weights, rows) {
  const out=zeros(rows[0].length);
  for(let j=0;j<weights.length;j++){
    const w=weights[j], row=rows[j];
    if(w) for(let i=0;i<out.length;i++) out[i] += w*row[i];
  }
  return out;
}
export function scores(x,rows,scale=1) {return vector(rows.length,i=>dot(x,rows[i])*scale)}
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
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
export const polar=a=>vector(2*a.length,i=>(i%2?Math.sin:Math.cos)(a[i>>1]));
export function softmax(x,log=false){const max=Math.max(...x);const v=x.map(k=>Math.exp(k-max));
  const sum=v.reduce((a,b)=>a+b,0);
  return log?x.map(k=>k-max-Math.log(sum)):v.map(k=>k/sum);
}
export function linear(x,t,key){return add(scores(x,t[key+'.weight']),t[key+'.bias'])}
export const concat=(...xs)=>Float32Array.from(xs.flatMap(x=>Array.from(x)));
const half=new DataView(new ArrayBuffer(4));
export function halfRound(x){
  // The reference stores posterior probabilities in binary16.
  if(x===0)return 0;
  half.setFloat32(0,x);const bits=half.getUint32(0),exp=((bits>>>23)&255)-127;
  const step=2**Math.max(-24,exp-10),v=x/step,lo=Math.floor(v);
  return (v-lo===0.5?lo+(lo%2):Math.round(v))*step;
}
