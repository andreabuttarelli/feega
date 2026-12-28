import assert from 'node:assert/strict'
import { test } from 'node:test'

test('the chat column width the user chose is read back and saved per project', async () => {
  const stored = new Map([['feega.chat.width.project', '420']])
  const rows = []
  globalThis.window = { innerWidth: 1440, innerHeight: 900 }
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)) }
  globalThis.addEventListener = () => {}
  globalThis.blood = {}
  globalThis.feegaSay = (head, said) => rows.push(...said)
  globalThis.feegaSend = () => {}

  await import('./area-chatwin.js')
  await new Promise((done) => setTimeout(done, 100))

  assert.equal(rows.find((row) => row.startsWith('state\t')).split('\t')[8], '420')

  globalThis.feegaSend(JSON.stringify({ kind: 'chatwin', dock: 500 }))
  assert.equal(stored.get('feega.chat.width.project'), '500')

  globalThis.feegaSend(JSON.stringify({ kind: 'chatwin', dock: 0 }))
  assert.equal(stored.get('feega.chat.width.project'), '500')
})
