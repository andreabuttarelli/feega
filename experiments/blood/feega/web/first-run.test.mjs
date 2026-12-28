import assert from 'node:assert/strict'
import { test } from 'node:test'

const stored = new Map()
const said = []
const heard = new EventTarget()
globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)) }
globalThis.addEventListener = heard.addEventListener.bind(heard)
globalThis.feegaSay = (head, rows) => said.push(...rows)
globalThis.feegaSend = () => {}
globalThis.blood = {}

await import('./area-start.js')

const open = (project) => {
  said.length = 0
  heard.dispatchEvent(new CustomEvent('feega-message', { detail: { kind: 'app', project, url: '' } }))
}

test('with one thing to do there is no first run question', () => {
  open('alpha')

  assert.equal(said.includes('first'), false)
  assert.equal(stored.get('feega.firstrun.done.alpha'), '1')
})

test('the new project flow asks which of the two', () => {
  stored.set('feega.newProjectFlow', '1')
  open('beta')

  assert.equal(said.includes('first'), true)
  assert.equal(stored.has('feega.firstrun.done.beta'), false)
})
