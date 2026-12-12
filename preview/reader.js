import {readJwc} from './jwc.js'
// This worker reads one document, transfers only drawable geometry, and then exits.
import {openCad} from 'ezpzfile-cad'

// Android 9 shipped with a WebView predating flat and flatMap.
if (!Array.prototype.flat) Array.prototype.flat = function () {
  const result = []
  for (const row of this) {
    if (Array.isArray(row)) for (const value of row) result.push(value)
    else result.push(row)
  }
  return result
}
if (!Array.prototype.flatMap) Array.prototype.flatMap = function (fn) { return this.map(fn).flat() }

function limit(test) {
  if (test) throw {code: 'too-large'}
}

self.onmessage = async ({data}) => {
  const send = value => self.postMessage(value)
  try {
    const bytes = new Uint8Array(data.bytes)
    limit(bytes.byteLength > 32 * 1024 * 1024)
    let last = 0
    const jwc = String.fromCharCode(...bytes.subarray(0,13)) === 'jw_cad(c)data'
    const result = jwc ? readJwc(bytes) : await openCad(bytes, (_, ratio) => {
      if (ratio - last >= 0.05 && ratio <= 1) {
        last = ratio
        send({progress: ratio})
      }
    }, {name:'drawing.' + data.ext, threeD:false})
    const transfer = new Set()
    const output = {kind: result.kind, incomplete: result.meta.warnings.length > 0}
    if (result.kind === '2d') {
      output.sheets = result.sheets.filter(sheet => sheet.items.length)
      if (!output.sheets.length) throw {code: 'empty'}
      limit(output.sheets.reduce((n, s) => n + s.items.length, 0) > 300000)
      output.layers = result.layers
      for (const sheet of output.sheets) {
        if (sheet.completeness !== 'full') output.incomplete = true
        for (const item of sheet.items) if (item.kind === 'image') transfer.add(item.png.buffer)
      }
    } else {
      const {bbox, buckets, edges = [], stats} = result.geometry
      limit(stats.triangles > 1200000 || buckets.length > 10000 ||
        edges.reduce((n, e) => n + e.positions.length, 0) > 12000000)
      if (!stats.triangles && !edges.length) throw {code: 'empty'}
      if (!bbox.min.concat(bbox.max).every(Number.isFinite)) throw {code: 'corrupt'}
      for (const b of buckets) {
        delete b.ranges
        for (const field of [b.positions, b.normals, b.indices]) transfer.add(field.buffer)
      }
      for (const e of edges) transfer.add(e.positions.buffer)
      Object.assign(output, {bbox, buckets, edges, triangles: stats.triangles})
    }
    self.postMessage(output, [...transfer])
  } catch (err) {
    send({error: typeof err.code === 'string' ? err.code : 'corrupt'})
  }
}
