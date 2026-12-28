import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { mock, test } from 'node:test'
import vm from 'node:vm'

const here = import.meta.dirname

function nativeHost() {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-'))
  execFileSync(process.execPath, [path.join(here, 'bridge.mjs'), dist])
  const [, script] = fs.readFileSync(path.join(dist, 'bridge.html'), 'utf8').match(/<script>\n([\s\S]*?)<\/script>/)
  fs.rmSync(dist, { recursive: true })
  const posted = []
  const world = { webkit: { messageHandlers: { feega: { postMessage: (m) => posted.push({ ...m }) } } }, navigator: {}, TextEncoder, TextDecoder }
  world.globalThis = world
  vm.runInNewContext(script, world)
  return { world, posted }
}

test('in the Mac app, opening a page, copying and desktop actions reach the shell', async () => {
  const { world, posted } = nativeHost()

  world.open('https://www.feega.app/changelog')
  await world.navigator.clipboard.writeText('hello')
  world.feegaDesk('reveal')

  assert.deepEqual(posted, [{ open: 'https://www.feega.app/changelog' }, { copy: 'hello' }, { desk: 'reveal' }])
})

test('a link still opens while the engine is away', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  const opened = []
  globalThis.location = { protocol: 'http:', host: '127.0.0.1:1' }
  globalThis.WebSocket = class { static OPEN = 1; readyState = 0; addEventListener() {}; close() {} }
  globalThis.open = (url) => opened.push(url)
  await import('./engine.js')

  globalThis.feegaWire(JSON.stringify({ kind: 'external', url: 'https://www.feega.app/changelog' }))
  globalThis.feegaWire(JSON.stringify({ kind: 'sign-in' }))

  assert.deepEqual(opened, ['https://www.feega.app/changelog'])
})
