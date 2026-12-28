import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { brotliDecompressSync } from 'node:zlib'

const HEADER = 48
const HHEA_INDEX = 2
const GLYF_INDEX = 10
const LOCA_INDEX = 11

function hhea(file) {
  let at = HEADER
  const number = () => {
    let value = 0
    for (;;) {
      const byte = file[at++]
      value = value * 128 + (byte & 127)
      if (byte < 128) { return value }
    }
  }
  let offset = 0
  let found = -1
  for (let k = 0; k < file.readUInt16BE(12); k++) {
    const flags = file[at++]
    const index = flags & 63
    if (index === 63) { at += 4 }
    const transformed = index === GLYF_INDEX || index === LOCA_INDEX ? flags >> 6 === 0 : flags >> 6 !== 0
    const length = number()
    const size = transformed ? number() : length
    if (index === HHEA_INDEX) { found = offset }
    offset += size
  }
  return brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20))).subarray(found)
}

test('the UI font has no external leading, so macOS keeps every wrapped line', () => {
  const table = hhea(readFileSync(new URL('./font.woff2', import.meta.url)))
  const [ascender, descender, lineGap] = [table.readInt16BE(4), table.readInt16BE(6), table.readInt16BE(8)]

  assert.equal(lineGap, 0)
  assert.equal(ascender - descender, 1377)
})
