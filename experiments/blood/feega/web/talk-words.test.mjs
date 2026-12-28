import assert from 'node:assert/strict'
import test from 'node:test'

const heard = []
const listeners = {}
globalThis.addEventListener = (kind, fn) => { listeners[kind] = fn }
globalThis.feegaSay = (head, rows) => heard.push(...rows)
await import('./area-talk.js')

const tell = (detail) => {
  heard.length = 0
  listeners['feega-message']({ detail })
  return heard.map((row) => row.split('\t'))
}
const event = (body) => tell({ kind: 'ai-event', event: body })
const tool = (over) => ({ id: 't1', title: 'mcp__feega__feega_screenshot', kind: 'other', status: 'running', diffs: [], paths: [], ...over })
const snapshot = (items) => tell({ kind: 'ai-chat', chat: 'c1', agent: 'opencode', state: 'ready', items })

test('a Feega tool is named by what it is doing', () => {
  const [row] = event({ kind: 'tool', tool: tool() })

  assert.equal(row[3], 'Looking at the page')
  assert.equal(row[11], 'Looking at the page')
})

test('another tool keeps its own title', () => {
  const [row] = event({ kind: 'tool', tool: tool({ title: 'npm test', kind: 'execute' }) })

  assert.equal(row[3], 'npm test')
  assert.equal(row[11], '')
})

test('a permission asks by the action, with the command under it', () => {
  const [row] = event({ kind: 'permission', id: 'p1', tool: tool({ title: 'Delete build output', kind: 'execute', command: 'rm -rf dist' }), options: [] })

  assert.equal(row[4], 'delete build output')
  assert.equal(row[7], 'rm -rf dist')
})

test('a permission to edit names the file and lists the paths', () => {
  const [row] = event({ kind: 'permission', id: 'p1', tool: tool({ title: 'edit', kind: 'edit', diffs: [{ path: 'src/app.css', before: 'a', after: 'b' }] }), options: [] })

  assert.equal(row[4], 'change app.css')
  assert.equal(row[7], 'src/app.css')
})

test('notes that dev hides never reach the thread', () => {
  const rows = snapshot([{ kind: 'note', text: 'Switched to Codex' }, { kind: 'agent', text: 'Testing it. About 12k tokens.' }, { kind: 'note', text: 'This run read GitHub issues. Feega now asks before sending.' }])

  assert.deepEqual(rows.filter((row) => row[0] === 'item').map((row) => row.slice(1, 3)), [['note', 'Feego read text written by others on GitHub, so it will ask before sending anything']])
})

test('an error is shown short, with the rest as details', () => {
  const [row] = event({ kind: 'failed', reason: 'The model is overloaded. Request id 42\nstack line' })

  assert.deepEqual(row.slice(1), ['error', 'The model is overloaded.', 'Request id 42\\nstack line', '0', '0'])
})

test('an interrupted answer is information that can be tried again', () => {
  const [row] = event({ kind: 'failed', reason: 'This answer was interrupted' })

  assert.deepEqual(row.slice(4), ['1', '1'])
})

test('a stopped turn that was cut off can be tried again', () => {
  const rows = snapshot([{ kind: 'note', text: 'Stopped', cutOff: true }])

  assert.deepEqual(rows.find((row) => row[1] === 'note').slice(2), ['Stopped', '1'])
})

test('the element chip carries the short label only', () => {
  const rows = snapshot([{ kind: 'user', text: 'bigger', context: 'source: src/routes/+page.svelte:41:2\nselector: h1.title' }])

  assert.deepEqual(rows.find((row) => row[1] === 'user').slice(2, 6), ['bigger', 'heading', '', '0'])
})

test('a page chip is named after its route', () => {
  const rows = snapshot([{ kind: 'user', text: 'hi', context: 'page: /blog/first?x=1' }])

  assert.equal(rows.find((row) => row[1] === 'user')[3], 'blog / first')
})

test('a prompt Feega wrote shows its words and keeps the rest', () => {
  const rows = snapshot([{ kind: 'user', text: 'Fix these problems:\n- one' }])

  assert.equal(rows.find((row) => row[1] === 'user')[2], 'fix these problems')
  assert.deepEqual(rows.find((row) => row[0] === 'sent'), ['sent', 'Fix these problems:\\n- one'])
})

test('a Feega task asking for an app shows its card after the reply', () => {
  const rows = snapshot([
    { kind: 'user', text: 'Read my mail', origin: 'feega', connect: [{ toolkit: 'gmail', label: 'Gmail' }] },
    { kind: 'agent', text: 'I need your mail.' }
  ])

  assert.deepEqual(rows.filter((row) => row[0] === 'item').map((row) => row.slice(1, 4)), [['feega'], ['agent', 'I need your mail.'], ['connect', 'gmail', 'Gmail']])
})

test('connected apps mark their cards', () => {
  const [row] = tell({ kind: 'connected-apps', view: { step: 'ready', toolkits: [{ slug: 'gmail', connected: true }, { slug: 'slack', connected: false }] } })

  assert.deepEqual(row, ['linked', 'gmail'])
})
