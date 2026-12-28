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

const { parseFrontmatter, rewriteKey } = await import('./area-data.js')

const POST = '---\ntitle: "Hello: world"\n# keep me\ndate: 2026-12-01\ndraft: false\ntags:\n  - news\n  - dev\n---\n\nBody.\n'

test('a block list of tags reads as a list', () => {
  assert.deepEqual(parseFrontmatter(POST).data.tags, ['news', 'dev'])
})

test('editing the draft key leaves every other line untouched', () => {
  assert.equal(rewriteKey(POST, 'draft', true), POST.replace('draft: false', 'draft: true'))
})

test('editing a block list writes a block list', () => {
  assert.equal(rewriteKey(POST, 'tags', ['news', 'ops']), POST.replace('  - dev', '  - ops'))
})

test('a key the file lacks is added before the closing fence', () => {
  assert.equal(rewriteKey(POST, 'author', 'Ada'), POST.replace('\n---\n\nBody', '\nauthor: "Ada"\n---\n\nBody'))
})

test('windows line endings survive an edit', () => {
  const crlf = POST.replace(/\n/g, '\r\n')
  assert.equal(rewriteKey(crlf, 'draft', true), crlf.replace('draft: false', 'draft: true'))
})

test('a text value is written quoted, as the engine editor writes it', () => {
  assert.equal(rewriteKey(POST, 'title', 'Second post'), POST.replace('"Hello: world"', '"Second post"'))
})
