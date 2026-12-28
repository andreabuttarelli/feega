import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

const areas = fs.readdirSync(import.meta.dirname).filter((f) => f.startsWith('area-'))

test('no module traps the sender, so the chain cannot loop', () => {
  const trapped = areas.filter((f) => /defineProperty\([^)]*'feegaSend'/.test(fs.readFileSync(new URL(f, import.meta.url), 'utf8')))

  assert.deepEqual(trapped, [])
})

test('the native bridge page loads the sender before the areas that wrap it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'feega-bridge-'))
  fs.writeFileSync(path.join(dir, 'area-one.js'), '')
  execFileSync(process.execPath, [new URL('./bridge.mjs', import.meta.url).pathname, dir])
  const scripts = [...fs.readFileSync(path.join(dir, 'bridge.html'), 'utf8').matchAll(/src="([^"]+)"/g)].map((m) => m[1])

  assert.ok(scripts.includes('send.js'))
  assert.ok(scripts.indexOf('send.js') < scripts.indexOf('area-one.js'))
})
