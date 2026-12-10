// SIMD dot products for the large frozen association tables. The kernel is
// assembled here so the browser bundle and its source stay a single JS module.
const i32=0x7f,f32=0x7d,v128=0x7b;
const leb=n=>n<128?[n]:[(n&127)|128,...leb(n>>>7)];
const block=data=>[...leb(data.length),...data];
const utf=s=>block(Array.from(new TextEncoder().encode(s)));
const get=n=>[0x20,n],set=n=>[0x21,n],num=n=>[0x41,n];
const inc=(n,by)=>[...get(n),...num(by),0x6a,...set(n)];
const simd=n=>[0xfd,...leb(n)];
const vload=[...simd(0),2,0],vadd=simd(228),vmul=simd(230);
const lane=i=>[...simd(31),i];
function moduleBytes(){
  // (matrix pointer, input pointer, output pointer, rows, columns) -> void
  const code=[2,3,i32,1,v128, // locals: row, byte offset, input row address, accumulator
    0x02,0x40,0x03,0x40,...get(5),...get(3),0x4f,0x0d,1,
    ...get(0),...get(5),...get(4),0x6c,...num(4),0x6c,0x6a,...set(7),
    ...num(0),...set(6),...simd(12),...Array(16).fill(0),...set(8),
    0x02,0x40,0x03,0x40,...get(6),...get(4),...num(4),0x6c,0x4f,0x0d,1,
    ...get(8),...get(7),...get(6),0x6a,...vload,...get(1),...get(6),0x6a,...vload,...vmul,...vadd,...set(8),
    ...inc(6,16),0x0c,0,0x0b,0x0b,
    ...get(2),...get(5),...num(4),0x6c,0x6a,
    ...get(8),...lane(0),...get(8),...lane(1),0x92,...get(8),...lane(2),0x92,...get(8),...lane(3),0x92,
    0x38,2,0,...inc(5,1),0x0c,0,0x0b,0x0b,0x0b];
  return Uint8Array.from([0,97,115,109,1,0,0,0,
    1,...block([1,0x60,5,i32,i32,i32,i32,i32,0]),
    3,...block([1,0]),5,...block([1,0,1]),
    7,...block([2,...utf('memory'),2,0,...utf('rows'),0,0]),
    10,...block([1,...block(code)])]);
}
export function matrixKernel(){
  const wasm=new WebAssembly.Instance(new WebAssembly.Module(moduleBytes())).exports;
  let cursor=0;
  function reserve(count){
    const ptr=cursor;cursor+=count*4;
    if(cursor>wasm.memory.buffer.byteLength)wasm.memory.grow(Math.ceil((cursor-wasm.memory.buffer.byteLength)/65536));
    return ptr;
  }
  const view=(p,n)=>new Float32Array(wasm.memory.buffer,p,n);
  return function compile(rows,transpose=false){
    const height=transpose?rows[0].length:rows.length,width=transpose?rows.length:rows[0].length;
    const stride=Math.ceil(width/4)*4,p=reserve(height*stride),input=reserve(stride),output=reserve(height);
    const table=view(p,height*stride);
    if(transpose){
      for(let j=0;j<width;j++)for(let i=0;i<height;i++)table[i*stride+j]=rows[j][i];
    }else rows.forEach((row,i)=>table.set(row,i*stride));
    return x=>{
      view(input,stride).set(x);
      wasm.rows(p,input,output,height,stride);
      return view(output,height).slice();
    };
  };
}
