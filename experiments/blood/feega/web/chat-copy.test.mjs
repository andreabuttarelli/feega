import assert from 'node:assert/strict'
import { test } from 'node:test'

test('copy puts the picked chat text on the clipboard unless something else is selected', async () => {
  const listeners = {}
  let selected = ''
  globalThis.window = { innerWidth: 1440, innerHeight: 900 }
  globalThis.localStorage = { getItem: () => null, setItem: () => {} }
  globalThis.document = { getSelection: () => ({ toString: () => selected }), activeElement: null }
  globalThis.addEventListener = (name, listener) => { listeners[name] = listener }
  globalThis.blood = {}
  globalThis.feegaSay = () => {}
  globalThis.feegaSend = () => {}

  await import('./area-chatwin.js')
  await new Promise((done) => setTimeout(done, 100))

  const copy = () => {
    const out = { text: null, stopped: false }
    listeners.copy({ clipboardData: { setData: (_, text) => { out.text = text } }, preventDefault: () => { out.stopped = true } })
    return out
  }

  assert.deepEqual(copy(), { text: null, stopped: false })
  globalThis.feegaSend(JSON.stringify({ kind: 'chatwin', picked: 'alpha beta' }))
  assert.deepEqual(copy(), { text: 'alpha beta', stopped: true })
  selected = 'other'
  assert.deepEqual(copy(), { text: null, stopped: false })
})
