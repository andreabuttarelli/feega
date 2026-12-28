import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const source = fs.readFileSync(new URL('./area-flows.js', import.meta.url), 'utf8')
const trap = source.match(/const dispatchSend = [\s\S]*?\n\} catch \{\}\n/)[0]

test('wrapping the sender keeps the engine at the end of the chain', () => {
  const page = {}
  new Function('globalThis', `let rawSend = null; const command = () => false; ${trap}`)(page)
  const sent = [], seen = []
  page.feegaSend = (json) => sent.push(json)
  const next = page.feegaSend
  page.feegaSend = (json) => { seen.push(json); next(json) }

  page.feegaSend('{"kind":"x"}')

  assert.deepEqual([seen, sent], [['{"kind":"x"}'], ['{"kind":"x"}']])
})
