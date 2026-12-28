import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const read = (name) => fs.readFileSync(new URL(name, import.meta.url), 'utf8')
const cut = (source, start) => source.match(new RegExp(`${start}[\\s\\S]*?\\n}\\n`))[0]

function askedByPanel(frame) {
  const body = cut(read('./area-inspector.js'), 'function ask\\(iframe')
  new Function('bridge', 'frame', 'INSPECT', 'INSPECT_TIMEOUT_MS', 'setTimeout', `${body}; ask(frame, { x: 1, y: 1 })`)({ nextId: 0, pending: new Map() }, frame, 'feega:inspect', 1, () => 0)
}

function askedByCanvas(frame) {
  const body = cut(read('./embeds.js'), 'function inspectAt')
  new Function('all', 'setTimeout', `let inspectSeq = 0; const inspections = new Map(); ${body}; inspectAt(0, 1, 1, () => {})`)(new Map([[0, { f: frame }]]), () => 0)
}

test('the canvas and the properties panel never share a question id', () => {
  const ids = []
  const frame = { getAttribute: () => '/', contentWindow: { postMessage: (message) => ids.push(message.id) } }

  askedByPanel(frame)
  askedByCanvas(frame)

  assert.equal(ids.length, 2)
  assert.notEqual(ids[0], ids[1])
})
