import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const source = fs.readFileSync(new URL('./area-inspector.js', import.meta.url), 'utf8')
const cut = (start) => source.match(new RegExp(`${start}[\\s\\S]*?\\n}\\n`))[0]
const table = source.match(/const WIDTH_SLOT = .*\n/)[0]

function hit(device, x, y) {
  const wrap = { getBoundingClientRect: () => ({ left: 100, top: 50, right: 100 + device / 2, bottom: 950, width: device / 2, height: 900 }) }
  const frame = { style: { width: '100%' }, offsetWidth: device, parentElement: wrap, getBoundingClientRect: wrap.getBoundingClientRect }
  const page = { querySelectorAll: () => [{ ...frame, closest: () => null }] }
  return new Function('document', `${table}${cut('function frames\\(')}${cut('function slotOf')}${cut('function hitFrame')}; return hitFrame(${x}, ${y})`)(page)
}

test('a click on a page that fills its frame lands on the same page point', () => {
  const at = hit(1440, 300, 150)
  assert.deepEqual([at.slot, at.x, at.y], [0, 400, 200])
})

test('a click on the phone and on the tablet knows its device', () => {
  assert.equal(hit(390, 120, 60).slot, 1)
  assert.equal(hit(768, 120, 60).slot, 2)
})
