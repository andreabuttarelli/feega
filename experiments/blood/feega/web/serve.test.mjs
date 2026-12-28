import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import { createPreviewServer } from './serve.mjs'

const listen = (server, port = 0) => new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server.address().port)))

const freePort = async () => {
  const server = net.createServer()
  const port = await listen(server)
  await new Promise((resolve) => server.close(resolve))
  return port
}

const close = (server) => new Promise((resolve) => server.close(resolve))

test('preview proxy passes redirects, query and cookies through and keeps deep paths', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.serve-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  let accountOrigin = ''
  const account = http.createServer((req, res) => {
    if (req.url === '/auth/callback?code=ok') {
      res.writeHead(303, { location: `${accountOrigin}/cli/callback?cli_port=4000&cli_state=s1`, 'set-cookie': ['sb-a=1; Path=/', 'sb-b=2; Path=/'] })
      res.end()
      return
    }
    if (req.url === '/auth/callback?code=link') {
      res.writeHead(303, { location: '/login?error=link' })
      res.end()
      return
    }
    if (req.url === '/auth/confirm?token_hash=h&type=signup') {
      res.writeHead(308, { location: '/login?error=blockedDomain' })
      res.end()
      return
    }
    if (req.url === '/auth/confirm?token_hash=h&type=magiclink') {
      res.writeHead(302, { location: `//${new URL(accountOrigin).host}/cli/callback?cli_port=4000&cli_state=s1` })
      res.end()
      return
    }
    res.writeHead(404)
    res.end('nope')
  })
  const accountPort = await listen(account)
  accountOrigin = `http://127.0.0.1:${accountPort}`
  const previewPort = await freePort()
  const { server: preview } = createPreviewServer({ dir, port: previewPort, account: accountOrigin })
  await listen(preview, previewPort)
  try {
    const base = `http://127.0.0.1:${previewPort}`
    const moved = await fetch(`${base}/auth/callback?code=ok`, { redirect: 'manual' })
    assert.equal(moved.status, 303)
    assert.equal(moved.headers.get('location'), `${base}/cli/callback?cli_port=4000&cli_state=s1`)
    assert.deepEqual(moved.headers.getSetCookie(), ['sb-a=1; Path=/', 'sb-b=2; Path=/'])

    const relative = await fetch(`${base}/auth/callback?code=link`, { redirect: 'manual' })
    assert.equal(relative.status, 303)
    assert.equal(relative.headers.get('location'), '/login?error=link')

    const permanent = await fetch(`${base}/auth/confirm?token_hash=h&type=signup`, { redirect: 'manual' })
    assert.equal(permanent.status, 308)
    assert.equal(permanent.headers.get('location'), '/login?error=blockedDomain')

    const protocolRelative = await fetch(`${base}/auth/confirm?token_hash=h&type=magiclink`, { redirect: 'manual' })
    assert.equal(protocolRelative.status, 302)
    assert.equal(protocolRelative.headers.get('location'), `${base}/cli/callback?cli_port=4000&cli_state=s1`)

    const deep = await fetch(`${base}/app/settings/billing?checkout=success&session_id=cs_1`)
    assert.equal(deep.status, 200)
    assert.match(deep.headers.get('content-type') ?? '', /text\/html/)
    assert.match(await deep.text(), /blood/)

    const foreign = await fetch(`${base}/login?/login`, { method: 'POST', redirect: 'manual', headers: { origin: 'https://evil.example' }, body: 'x' })
    assert.equal(foreign.status, 403)
  } finally {
    await close(preview)
    await close(account)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
