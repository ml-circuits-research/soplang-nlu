// The generated archives contain a single deflated entry.
export async function inflateArchive(source) {
  let bytes
  if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
    bytes = new Uint8Array(source.buffer ?? source, source.byteOffset ?? 0, source.byteLength)
  } else {
    const response = await fetch(source)
    if (!response.ok) throw Error('Unable to load ' + source + ' (HTTP ' + response.status + ')')
    bytes = new Uint8Array(await response.arrayBuffer())
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 30 || view.getUint32(0, true) !== 0x04034b50 || view.getUint16(8, true) !== 8) {
    throw Error('Invalid portable NLU ZIP')
  }
  const start = 30 + view.getUint16(26, true) + view.getUint16(28, true)
  const end = start + view.getUint32(18, true)
  if (end > bytes.length) throw Error('Truncated portable NLU ZIP')
  const packed = new Blob([bytes.subarray(start, end)])
  const body = await new Response(packed.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
  if (body.byteLength !== view.getUint32(22, true)) throw Error('Truncated portable NLU archive entry')
  return body
}
