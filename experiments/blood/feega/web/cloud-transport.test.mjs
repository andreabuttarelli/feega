import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import WebSocket, { WebSocketServer } from 'ws'
import { createPreviewServer } from './serve.mjs'

const listen = (server, port = 0) => new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server.address().port)))
const close = (server) => new Promise((resolve) => server.close(resolve))

test('the editor socket carries app messages, edits and chat over the same feega-host transport', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.transport-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const heard = []
  const engine = http.createServer()
  const wss = new WebSocketServer({ server: engine, path: '/feega-host' })
  wss.on('connection', (socket) => {
    socket.on('message', (data) => {
      const message = JSON.parse(String(data))
      heard.push(message)
      if (message.kind === 'ready') {
        socket.send(JSON.stringify({ kind: 'app', url: 'http://127.0.0.1:9/live/', project: 'shop', route: '/pricing' }))
        socket.send(JSON.stringify({ kind: 'routes', routes: [{ route: '/', dynamic: false }, { route: '/pricing', dynamic: false }] }))
      }
    })
  })
  const enginePort = await listen(engine)
  const previewPort = await new Promise((resolve) => {
    const probe = http.createServer()
    probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)) })
  })
  const { server: preview } = createPreviewServer({ dir, port: previewPort, engine: `http://127.0.0.1:${enginePort}` })
  await listen(preview, previewPort)
  try {
    const socket = new WebSocket(`ws://127.0.0.1:${previewPort}/feega-host`, { origin: `http://127.0.0.1:${previewPort}` })
    const got = []
    socket.on('message', (data) => got.push(JSON.parse(String(data))))
    await new Promise((resolve, reject) => {
      socket.once('open', resolve)
      socket.once('error', reject)
    })
    socket.send(JSON.stringify({ kind: 'ready' }))
    socket.send(JSON.stringify({ kind: 'edit', ask: { at: 'src/App.svelte:1:0', prop: 'text', value: 'Hi', was: 'Hello', route: '/pricing', viewport: 1440, instance: 0, selector: 'h1' } }))
    socket.send(JSON.stringify({ kind: 'ai-send', text: 'make the heading blue', context: null, images: [] }))
    const deadline = Date.now() + 2000
    while ((got.length < 2 || heard.length < 3) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(got[0].kind, 'app')
    assert.equal(got[0].url, 'http://127.0.0.1:9/live/')
    assert.equal(got[0].route, '/pricing')
    assert.equal(got[1].kind, 'routes')
    assert.deepEqual(heard.map((m) => m.kind), ['ready', 'edit', 'ai-send'])
    assert.equal(heard[1].ask.value, 'Hi')
    assert.equal(heard[2].text, 'make the heading blue')
    socket.close()
  } finally {
    wss.close()
    await close(preview)
    await close(engine)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('the socket upgrade refuses a foreign host or origin', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.transport-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const previewPort = await new Promise((resolve) => {
    const probe = http.createServer()
    probe.listen(0, '127.0.0.1', () => { const port = probe.address().port; probe.close(() => resolve(port)) })
  })
  const { server: preview } = createPreviewServer({ dir, port: previewPort, engine: 'http://127.0.0.1:9' })
  await listen(preview, previewPort)
  try {
    const refused = await new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port: previewPort, path: '/feega-host', headers: { host: 'evil.example', origin: 'http://evil.example', connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } })
      req.on('response', (res) => resolve(res.statusCode))
      req.on('upgrade', () => resolve('upgraded'))
      req.on('error', () => resolve('error'))
      req.end()
    })
    assert.equal(refused, 403)
  } finally {
    await close(preview)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
