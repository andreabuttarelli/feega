import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { shellHostRow } from './shell-host.js'

test('a browser tab reports the web host', () => {
  assert.equal(shellHostRow({ pathname: '/', tauri: false }), 'host\tweb')
})

test('the desktop bridge leaves the host to the native app', () => {
  assert.equal(shellHostRow({ pathname: '/bridge.html', tauri: false }), null)
  assert.equal(shellHostRow({ pathname: '/', tauri: true }), null)
})

test('the web area sends its host row once the app is booted', () => {
  const source = fs.readFileSync(new URL('./area-shell.js', import.meta.url), 'utf8')
  assert.match(source, /shellHostRow/)
  assert.match(source, /feegaSay\('shell'/)
})

test('the blood shell area says not available here', () => {
  const source = fs.readFileSync(new URL('../src/shell.blood', import.meta.url), 'utf8')
  assert.match(source, /not available here/)
})
