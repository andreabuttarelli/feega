import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const source = fs.readFileSync(new URL('./native-pages.js', import.meta.url), 'utf8')

function host() {
  const asked = [], heard = []
  const element = () => ({ style: {}, dataset: {}, append(child) { child.parentElement = this } })
  const world = { webkit: { messageHandlers: { feega: { postMessage: (body) => asked.push(body) } } } }
  const document = { createElement: element, body: { insertBefore: () => {} } }
  new Function('globalThis', 'document', 'location', 'dispatchEvent', source)(world, document, { origin: 'http://127.0.0.1', href: 'http://127.0.0.1/' }, (event) => heard.push(event))
  return { world, asked, heard }
}

test('an area can ask a native page and hears its answer from the same page', () => {
  const { world, asked, heard } = host()
  world.feegaPageSaid(1, { type: 'feega:source-map:ready' })
  heard[0].source.postMessage({ type: 'feega:inspect', id: 'panel-1' })

  assert.deepEqual(asked, [{ slot: 1, post: '{"type":"feega:inspect","id":"panel-1"}' }])
  world.feegaPageSaid(1, { type: 'feega:inspect:result', id: 'panel-1' })
  assert.equal(heard[1].source, world.feegaStandIns.get(1).contentWindow)
  assert.equal(heard[1].data.id, 'panel-1')
})
