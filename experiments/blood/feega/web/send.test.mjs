import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'

const areas = fs.readdirSync(import.meta.dirname).filter((f) => f.startsWith('area-'))

test('no module traps the sender, so the chain cannot loop', () => {
  const trapped = areas.filter((f) => /defineProperty\([^)]*'feegaSend'/.test(fs.readFileSync(new URL(f, import.meta.url), 'utf8')))

  assert.deepEqual(trapped, [])
})
