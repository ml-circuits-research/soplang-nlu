import {readerInput} from '../../lib/syntax.mjs'
import {stationPosteriors} from '../../lib/stations.mjs'
import {writeNodes} from '../../strategies/rvss/writer.mjs'
import {segmentChannel} from '../brainvss/model/segment.mjs'
import {openPilot} from './pilot.mjs'

export async function loadRvssModel(source = new URL('./rvss.zip', import.meta.url)) {
  let bytes
  if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
    bytes = new Uint8Array(source.buffer ?? source, source.byteOffset ?? 0, source.byteLength)
  } else {
    const response = await fetch(source)
    if (!response.ok) throw Error('Unable to fetch rVSS model (HTTP ' + response.status + ')')
    bytes = new Uint8Array(await response.arrayBuffer())
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 30 || view.getUint32(0, true) !== 0x04034b50 || view.getUint16(8, true) !== 8) {
    throw Error('Invalid rVSS model ZIP')
  }
  const start = 30 + view.getUint16(26, true) + view.getUint16(28, true)
  const end = start + view.getUint32(18, true)
  if (end > bytes.length) throw Error('Truncated rVSS model ZIP')
  const body = new Blob([bytes.subarray(start, end)])
  const buffer = await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
  if (buffer.byteLength < 4 || buffer.byteLength !== view.getUint32(22, true)) throw Error('Truncated rVSS model')
  const headerLength = new DataView(buffer).getUint32(0, true)
  const weightOffset = 4 + headerLength
  if (weightOffset > buffer.byteLength || weightOffset % 4) throw Error('Invalid rVSS tensor offsets')
  const metadata = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)))
  return {metadata, buffer, weightOffset}
}

export async function openWorker({modelUrl, model} = {}) {
  const {metadata, buffer, weightOffset} = model ?? await loadRvssModel(modelUrl)
  if (metadata.format !== 'rvss-browser-v1') throw Error('Unsupported portable rVSS model format')
  const pilot = await openPilot(metadata, buffer, (words, gaps, tables, meta) => {
    const gapAtoms = gaps.map(gap => Array.from(gap).slice(0, 3).join(''))
    return segmentChannel(words, gapAtoms, tables, meta).crole
  }, weightOffset)
  let closed = false, id = 0
  return {
    ready: {ready: true, device: 'cpu', model: metadata.name, kind: 'vsa'},
    async ask(input) {
      if (closed) throw Error('rVSS worker is closed')
      const requestId = input.id ?? ++id
      try {
        return {id: requestId, ...await pilot.read(input)}
      } catch (error) {
        return {id: requestId, error: 'no circuit: ' + String(error?.message ?? error).slice(0, 200)}
      }
    },
    async close() { closed = true },
  }
}

export const rvss = {
  name: 'rvss',
  schema: 'syntax',
  async open(options = {}) {
    const worker = await openWorker(options)
    const {device, model, kind} = worker.ready
    const diagnostics = {projector: 'rvss', device, model, kind}
    async function analyse(text) {
      try {
        const input = readerInput(text)
        if (!input.words.length) throw Object.assign(Error('The message has no words.'), {status: 'no-graph'})
        const res = await worker.ask({...input, stations: stationPosteriors(text).post})
        if (res.error) throw Error(res.error)
        return {
          analyses: [{sop: writeNodes(text, res.nodes)}],
          analysisDiagnostics: {...diagnostics, status: 'ok', readback: res.readback, msPilot: res.ms_pilot, msReadback: res.ms_readback},
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        return {analyses: [], error: message, analysisDiagnostics: {...diagnostics, status: error?.status ?? 'error', error: message}}
      }
    }
    return {analyse, propose: analyse, close: worker.close}
  },
}
export default rvss
