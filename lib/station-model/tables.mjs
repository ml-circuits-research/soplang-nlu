import {readLegend} from './legend.mjs'

/** Expand the sparse station model into the tables used for inference. */
export function stationTables(model) {
  const legend = readLegend(model.legend)
  legend.variants = new Map(Object.entries(model.variants ?? {}))
  const n = legend.stations.length, v = model.symbols.length
  const emission = new Float64Array(n * v)
  const active = model.emission.map((row, symbol) => {
    const stations = []
    for (let k = 0; k < row.length; k += 2) { emission[row[k] * v + symbol] = row[k + 1]; stations.push(row[k]) }
    return stations
  })
  const base = Int32Array.from(legend.stations, station => station.like ?? station.index)
  // a station that shares the words of another is active wherever that one is
  const activeAll = active.map(rows => Int32Array.from(legend.stations.filter(station => rows.includes(base[station.index])).map(station => station.index)))
  const book = {
    symbols: model.symbols, transition: Float64Array.from(model.transition), start: Float64Array.from(model.start),
    end: Float64Array.from(model.end), emission, shape: Float64Array.from(model.shape), base, active: activeAll
  }
  const index = new Map(model.symbols.map((symbol, id) => [symbol, id]))
  return {legend, book, index}
}
