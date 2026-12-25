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
const zero=[...simd(12),...Array(16).fill(0)];
// The four lanes of an accumulator, added in their order, to a row of the output.
const total=(acc,row)=>[...get(2),...get(5),...num(4),0x6c,0x6a,
  ...get(acc),...lane(0),...get(acc),...lane(1),0x92,...get(acc),...lane(2),0x92,...get(acc),...lane(3),0x92,
  0x38,2,...leb(4*row)];
const term=(acc,address)=>[...get(acc),...get(address),...get(6),0x6a,...vload,...get(13),...vmul,...vadd,...set(acc)];
function moduleBytes(){
  // (matrix pointer, input pointer, output pointer, rows, columns) -> void
  // Four rows go side by side while four are left, then one at a time. A row has an accumulator of its own and adds
  // its products in the same order either way, so its value does not depend on its neighbours.
  const code=[4,3,i32,1,v128,4,i32,4,v128, // row, byte offset, row address, accumulator; three more addresses, bytes a row; input, three more accumulators
    ...get(4),...num(4),0x6c,...set(12),
    0x02,0x40,0x03,0x40,...get(5),...num(4),0x6a,...get(3),0x4b,0x0d,1,
    ...get(0),...get(5),...get(12),0x6c,0x6a,...set(7),
    ...get(7),...get(12),0x6a,...set(9),...get(9),...get(12),0x6a,...set(10),...get(10),...get(12),0x6a,...set(11),
    ...num(0),...set(6),...[8,14,15,16].flatMap(acc=>[...zero,...set(acc)]),
    0x02,0x40,0x03,0x40,...get(6),...get(12),0x4f,0x0d,1,
    ...get(1),...get(6),0x6a,...vload,...set(13),
    ...term(8,7),...term(14,9),...term(15,10),...term(16,11),
    ...inc(6,16),0x0c,0,0x0b,0x0b,
    ...total(8,0),...total(14,1),...total(15,2),...total(16,3),
    ...inc(5,4),0x0c,0,0x0b,0x0b,
    0x02,0x40,0x03,0x40,...get(5),...get(3),0x4f,0x0d,1,
    ...get(0),...get(5),...get(12),0x6c,0x6a,...set(7),
    ...num(0),...set(6),...zero,...set(8),
    0x02,0x40,0x03,0x40,...get(6),...get(12),0x4f,0x0d,1,
    ...get(1),...get(6),0x6a,...vload,...set(13),...term(8,7),
    ...inc(6,16),0x0c,0,0x0b,0x0b,
    ...total(8,0),...inc(5,1),0x0c,0,0x0b,0x0b,0x0b];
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
