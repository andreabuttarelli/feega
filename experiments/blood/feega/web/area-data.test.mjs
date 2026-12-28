import test from 'node:test'
import assert from 'node:assert/strict'

const sent = []
globalThis.feegaSend = (json) => sent.push(JSON.parse(json))
globalThis.addEventListener = () => {}
globalThis.setInterval = () => 0
globalThis.document = { getElementById: () => null, head: { appendChild() {} }, body: { appendChild() {} }, createElement: () => ({ style: {}, addEventListener() {} }) }

const { handleOp } = await import('./area-data.js')
await new Promise((resolve) => setTimeout(resolve, 5))

const asked = (message) => {
  sent.length = 0
  handleOp({ kind: '__data', ...message })

  return sent.at(-1)
}

test('opening an entry asks the engine to read it with the lowercase op', () => {
  assert.equal(asked({ op: 'entry-open', path: 'content/posts/a.md', coll: 'posts' }).ask.op, 'read')
})

test('creating an entry asks the engine to create it with the lowercase op', () => {
  assert.equal(asked({ op: 'entry-create', coll: 'posts', title: 'New' }).ask.op, 'create')
})

test('removing an entry asks the engine to remove it with the lowercase op', () => {
  assert.equal(asked({ op: 'entry-remove', path: 'content/posts/a.md' }).ask.op, 'remove')
})
