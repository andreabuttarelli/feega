import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const source = fs.readFileSync(new URL('./area-chatwin.js', import.meta.url), 'utf8')
const body = source.match(/function sendView\(\) {[\s\S]*?\n}\n/)[0]
const reported = (size) => {
  const rows = []
  new Function('window', 'say', `${body}; sendView()`)({ innerWidth: size[0], innerHeight: size[1] }, (said) => rows.push(...said))
  return rows
}

test('the hidden native bridge page does not report its own size as the window', () => {
  assert.deepEqual(reported([1, 1]), [])
  assert.deepEqual(reported([1440, 900]), ['view\t1440\t900'])
})
