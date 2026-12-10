export async function loadTables(source) {
  let bytes;
  if(source instanceof ArrayBuffer || ArrayBuffer.isView(source))bytes=new Uint8Array(source.buffer??source, source.byteOffset??0,source.byteLength);
  else {
    const response=await fetch(source);
    if(!response.ok)throw Error('Could not load brainVSS model ('+response.status+').');
    bytes=new Uint8Array(await response.arrayBuffer());
  }
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0,true)!==0x04034b50||view.getUint16(8,true)!==8)throw Error('Invalid brainVSS ZIP header.');
  const start=30+view.getUint16(26,true)+view.getUint16(28,true),size=view.getUint32(18,true);
  const packed=new Blob([bytes.subarray(start,start+size)]);
  const body=await new Response(packed.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  if(body.byteLength!==view.getUint32(22,true))throw Error('Truncated brainVSS weights.');
  const header=new DataView(body).getUint32(0,true);
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(body,4,header)));
  const tables={};
  function unpack(offset,shape,flat=false) {
    const length=shape.reduce((a,b)=>a*b,1);
    if(!shape.length)return new Float32Array(body,offset,1)[0];
    if(flat||shape.length===1)return new Float32Array(body,offset,length);
    const stride=length/shape[0]*4;
    return Array.from({length:shape[0]},(_,i)=>unpack(offset+i*stride,shape.slice(1)));
  }
  for(const [key,[offset,dims]] of Object.entries(meta.tables)){
    // Flatten only the final complex axis. The other axes index real rows.
    const shape=dims.slice();
    if(shape.length>=2&&shape.at(-1)===2&&!key.startsWith('seg.')){
      shape.pop();shape[shape.length-1]*=2;
    }
    tables[key]=unpack(4+header+4*offset,shape);
  }
  return {meta,tables};
}
