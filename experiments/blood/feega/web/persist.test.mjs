import test from 'node:test'
import assert from 'node:assert/strict'
import { createPersist } from './persist.js'

function fakeBlood(initial) {
  const enc = new TextEncoder()
  const dec = new TextDecoder()
  let text = initial ?? ''
  const memory = { buffer: new ArrayBuffer(1 << 16) }
  const e = {
    memory,
    blood_alloc: () => 1024,
    blood_free: () => {},
    read_state: (handle, ptr, len) => {
      const bytes = enc.encode(text)
      const n = Math.min(bytes.length, len)
      new Uint8Array(memory.buffer, ptr, n).set(bytes.subarray(0, n))
      return bytes.length
    },
    write_state: (handle, ptr, len) => {
      text = dec.decode(new Uint8Array(memory.buffer, ptr, len))
      return true
    }
  }
  return { blood: { e, handle: 1 }, read: () => text }
}

test('persist saves the Blood state only when it changes', () => {
  const fake = fakeBlood('{"draft":"hello"}')
  const written = []
  const persist = createPersist({ blood: () => fake.blood, link: () => ({ state: { read: () => null, write: (value) => written.push(value) } }) })

  assert.equal(persist.snapshot(), '{"draft":"hello"}')
  assert.equal(persist.save(), '{"draft":"hello"}')
  assert.equal(persist.save(), '{"draft":"hello"}')
  assert.deepEqual(written, [{ state: '{"draft":"hello"}' }])
})

test('persist restores saved Blood state on reload', () => {
  const fake = fakeBlood('')
  const persist = createPersist({ blood: () => fake.blood, link: () => ({ state: { read: () => ({ state: '{"draft":"kept"}' }), write: () => {} } }) })

  assert.equal(persist.restore(), true)
  assert.equal(fake.read(), '{"draft":"kept"}')
})

test('persist stays quiet when nothing was saved or the wasm exports are absent', () => {
  const fake = fakeBlood('')
  const persist = createPersist({ blood: () => ({ e: {}, handle: 1 }), link: () => ({ state: { read: () => null, write: () => {} } }) })

  assert.equal(persist.snapshot(), null)
  assert.equal(persist.restore(), false)
  assert.equal(fake.read(), '')
})
