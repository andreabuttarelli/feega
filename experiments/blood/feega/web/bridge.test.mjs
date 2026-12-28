import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

const here = import.meta.dirname
const webOnly = new Set(['host.js', 'stage-dots.js'])

test('the native bridge loads every script the web page loads, the sender first', () => {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-'))
  execFileSync(process.execPath, [path.join(here, 'bridge.mjs'), dist])
  const bridged = [...fs.readFileSync(path.join(dist, 'bridge.html'), 'utf8').matchAll(/<script type="module" src="([^"]+)">/g)].map((m) => m[1])
  fs.rmSync(dist, { recursive: true })
  const web = [...fs.readFileSync(path.join(here, 'patch.mjs'), 'utf8').matchAll(/import\('\.\/([a-z-]+\.js)'\)/g)].map((m) => m[1])

  assert.deepEqual(web.filter((script) => !webOnly.has(script) && !bridged.includes(script)), [])
  assert.equal(bridged[0], 'send.js')
})
