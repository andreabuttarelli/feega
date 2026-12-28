import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { brotliDecompressSync } from 'node:zlib'

const HEADER = 48
const CMAP_INDEX = 0
const HHEA_INDEX = 2
const HMTX_INDEX = 3
const GLYF_INDEX = 10
const LOCA_INDEX = 11

function sfnt(file) {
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
  const found = new Map()
  for (let k = 0; k < file.readUInt16BE(12); k++) {
    const flags = file[at++]
    const index = flags & 63
    if (index === 63) { at += 4 }
    const transformed = index === GLYF_INDEX || index === LOCA_INDEX ? flags >> 6 === 0 : flags >> 6 !== 0
    const length = number()
    const size = transformed ? number() : length
    found.set(index, { offset, transformed })
    offset += size
  }
  const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)))
  return (index) => {
    assert.equal(found.get(index).transformed, false)
    return data.subarray(found.get(index).offset)
  }
}

function glyphOf(cmap, code) {
  for (let k = 0; k < cmap.readUInt16BE(2); k++) {
    const table = cmap.subarray(cmap.readUInt32BE(8 + k * 8))
    if (table.readUInt16BE(0) !== 4) { continue }
    const count = table.readUInt16BE(6) / 2
    for (let i = 0; i < count; i++) {
      const start = table.readUInt16BE(16 + count * 2 + i * 2)
      if (code > table.readUInt16BE(14 + i * 2) || code < start) { continue }
      const delta = table.readUInt16BE(16 + count * 4 + i * 2)
      const range = 16 + count * 6 + i * 2
      const jump = table.readUInt16BE(range)
      return (delta + (jump ? table.readUInt16BE(range + jump + (code - start) * 2) : code)) & 0xffff
    }
  }
  return 0
}

const font = () => sfnt(readFileSync(new URL('./font.woff2', import.meta.url)))

test('the UI font has no external leading, so macOS keeps every wrapped line', () => {
  const table = font()(HHEA_INDEX)
  const [ascender, descender, lineGap] = [table.readInt16BE(4), table.readInt16BE(6), table.readInt16BE(8)]

  assert.equal(lineGap, 0)
  assert.equal(ascender - descender, 1377)
})

test('the browser measures text with the advances of the font it draws', () => {
  const table = font()
  const [cmap, hmtx] = [table(CMAP_INDEX), table(HMTX_INDEX)]
  const measured = readFileSync(new URL('../overlay/text.blood', import.meta.url), 'utf8')
    .match(/const ADVANCE: \[u16; 95\] = \[([^\]]+)\]/)[1].split(',').map(Number)
  const drawn = measured.map((_, i) => hmtx.readUInt16BE(glyphOf(cmap, 32 + i) * 4))

  assert.deepEqual(measured, drawn)
})
