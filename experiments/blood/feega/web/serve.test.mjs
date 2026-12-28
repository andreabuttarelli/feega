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

const rawRequest = (port, path, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers: { host: `127.0.0.1:${port}`, ...headers } }, (res) => {
      const chunks = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })

test('legacy hosts redirect permanently to the public site paths and locales', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.serve-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const previewPort = await freePort()
  const { server: preview } = createPreviewServer({ dir, port: previewPort })
  await listen(preview, previewPort)
  try {
    const moved = await rawRequest(previewPort, '/tools/text-to-video?x=1', { headers: { host: 'r.feega.app' } })
    assert.equal(moved.status, 308)
    assert.equal(moved.headers.location, 'https://www.feega.app/ai-video-generator?x=1')

    const locale = await rawRequest(previewPort, '/it/privacy/', { headers: { host: 'dalnulla.com' } })
    assert.equal(locale.status, 308)
    assert.equal(locale.headers.location, 'https://www.feega.app/privacy')

    const home = await rawRequest(previewPort, '/sign-in', { headers: { host: 'www.dalnulla.com' } })
    assert.equal(home.status, 308)
    assert.equal(home.headers.location, 'https://oh.feega.app/login')

    const local = await rawRequest(previewPort, '/tools/text-to-video')
    assert.equal(local.status, 200)
  } finally {
    await close(preview)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('marketing paths redirect permanently to feega.app', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.serve-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const previewPort = await freePort()
  const { server: preview } = createPreviewServer({ dir, port: previewPort })
  await listen(preview, previewPort)
  try {
    const privacy = await fetch(`http://127.0.0.1:${previewPort}/privacy?x=1`, { redirect: 'manual' })
    assert.equal(privacy.status, 301)
    assert.equal(privacy.headers.get('location'), 'https://feega.app/privacy?x=1')

    const changelog = await fetch(`http://127.0.0.1:${previewPort}/changelog/`, { redirect: 'manual' })
    assert.equal(changelog.status, 301)
    assert.equal(changelog.headers.get('location'), 'https://feega.app/changelog')

    const app = await fetch(`http://127.0.0.1:${previewPort}/app/links`, { redirect: 'manual' })
    assert.equal(app.status, 200)
  } finally {
    await close(preview)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('short route redirects answer directly with the original statuses', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.serve-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const previewPort = await freePort()
  const { server: preview } = createPreviewServer({ dir, port: previewPort })
  await listen(preview, previewPort)
  try {
    const open = await fetch(`http://127.0.0.1:${previewPort}/open?repo=owner/proj&ref=main&drop=1`, { redirect: 'manual' })
    assert.equal(open.status, 307)
    assert.equal(open.headers.get('location'), '/app/p/owner--proj?ref=main')

    const cloud = await fetch(`http://127.0.0.1:${previewPort}/app/cloud`, { redirect: 'manual' })
    assert.equal(cloud.status, 303)
    assert.equal(cloud.headers.get('location'), '/app')

    const cloudOpen = await fetch(`http://127.0.0.1:${previewPort}/app/cloud/open?repo=owner/proj`, { redirect: 'manual' })
    assert.equal(cloudOpen.status, 303)
    assert.equal(cloudOpen.headers.get('location'), '/app/p/owner--proj')

    const machines = await fetch(`http://127.0.0.1:${previewPort}/app/machines`, { redirect: 'manual' })
    assert.equal(machines.status, 308)
    assert.equal(machines.headers.get('location'), '/app/hosts')

    const sites = await fetch(`http://127.0.0.1:${previewPort}/app/sites`, { redirect: 'manual' })
    assert.equal(sites.status, 308)
    assert.equal(sites.headers.get('location'), '/app/studios')

    const settings = await fetch(`http://127.0.0.1:${previewPort}/app/settings`, { redirect: 'manual' })
    assert.equal(settings.status, 303)
    assert.equal(settings.headers.get('location'), '/app/settings/profile')
  } finally {
    await close(preview)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('robots, universal links and OAuth metadata are served with the original bodies and headers', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.serve-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const previewPort = await freePort()
  const { server: preview } = createPreviewServer({ dir, port: previewPort })
  await listen(preview, previewPort)
  try {
    const base = `http://127.0.0.1:${previewPort}`
    const robots = await fetch(`${base}/robots.txt`)
    assert.equal(robots.status, 200)
    assert.equal(robots.headers.get('content-type'), 'text/plain; charset=utf-8')
    assert.equal(robots.headers.get('cache-control'), 'public, max-age=3600')
    assert.equal(await robots.text(), 'User-agent: *\nDisallow: /\n')

    const aasa = await fetch(`${base}/.well-known/apple-app-site-association`)
    assert.equal(aasa.status, 200)
    assert.equal(aasa.headers.get('content-type'), 'application/json')
    assert.equal(aasa.headers.get('cache-control'), 'public, max-age=3600')
    assert.deepEqual(await aasa.json(), { applinks: { details: [{ appIDs: ['MYXSR852F6.app.feega.mobile'], components: [{ '/': '/pair' }] }] } })

    const auth = await fetch(`${base}/.well-known/oauth-authorization-server`)
    assert.equal(auth.headers.get('access-control-allow-origin'), '*')
    assert.deepEqual(await auth.json(), {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      revocation_endpoint: `${base}/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['mcp']
    })

    for (const path of ['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp']) {
      const resource = await fetch(`${base}${path}`)
      assert.equal(resource.headers.get('access-control-allow-origin'), '*')
      assert.deepEqual(await resource.json(), {
        resource: `${base}/mcp`,
        authorization_servers: [base],
        bearer_methods_supported: ['header'],
        scopes_supported: ['mcp'],
        resource_name: 'Feega'
      })
    }

    const preflight = await fetch(`${base}/.well-known/oauth-protected-resource`, { method: 'OPTIONS' })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*')
    assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET, POST, DELETE, OPTIONS')
    assert.equal(preflight.headers.get('access-control-max-age'), '600')
  } finally {
    await close(preview)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('server data, snapshot, share viewer, mobile, OAuth and MCP requests go to the account server; pages stay local', async () => {
  const dir = fs.mkdtempSync(path.join(import.meta.dirname, '.serve-test-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>blood</title>')
  const seen = []
  const account = http.createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`)
    if (req.url.startsWith('/v/')) { res.writeHead(404); res.end('Not found'); return }
    if (req.url.startsWith('/s/') && req.url.includes('/snapshot/')) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<p>snap</p>'); return }
    if (req.url.startsWith('/mobile/enter')) { res.writeHead(303, { location: 'https://abcdefghij.relay.test/' }); res.end(); return }
    if (req.url.startsWith('/app/confirm-link')) { res.writeHead(401, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'signed_out' })); return }
    if (req.url.startsWith('/app/admin/stats/__data.json')) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ type: 'data', nodes: [] })); return }
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, url: req.url }))
  })
  const accountPort = await listen(account)
  const accountOrigin = `http://127.0.0.1:${accountPort}`
  const previewPort = await freePort()
  const { server: preview } = createPreviewServer({ dir, port: previewPort, account: accountOrigin })
  await listen(preview, previewPort)
  try {
    const base = `http://127.0.0.1:${previewPort}`
    const v = await fetch(`${base}/v/tok`)
    assert.equal(v.status, 404)
    const snap = await fetch(`${base}/s/abcdefghij/snapshot/k/key/index.html`)
    assert.equal(await snap.text(), '<p>snap</p>')
    const mobile = await fetch(`${base}/mobile/enter?code=c`, { redirect: 'manual' })
    assert.equal(mobile.status, 303)
    assert.equal(mobile.headers.get('location'), 'https://abcdefghij.relay.test/')
    const confirm = await fetch(`${base}/app/confirm-link`, { method: 'POST', body: '' })
    assert.equal(confirm.status, 401)
    const token = await fetch(`${base}/oauth/token`, { method: 'POST', body: 'grant_type=authorization_code' })
    assert.equal(token.status, 200)
    const register = await fetch(`${base}/oauth/register`, { method: 'POST', body: '{}' })
    assert.equal(register.status, 200)
    const revoke = await fetch(`${base}/oauth/revoke`, { method: 'POST', body: 'token=x' })
    assert.equal(revoke.status, 200)
    const mcp = await fetch(`${base}/mcp`, { method: 'POST', body: '{}' })
    assert.equal(mcp.status, 200)
    const previewFile = await fetch(`${base}/p/abc/foo`)
    assert.equal(previewFile.status, 200)
    const site = await fetch(`${base}/feega-site.js`)
    assert.equal(site.status, 200)
    const sw = await fetch(`${base}/cloud-vm/sw.js`)
    assert.equal(sw.status, 200)
    const adminData = await fetch(`${base}/app/admin/stats/__data.json`)
    assert.equal(adminData.status, 200)

    const sessionPage = await fetch(`${base}/s/abcdefghij`)
    assert.match(await sessionPage.text(), /blood/)
    const studioPage = await fetch(`${base}/studio`)
    assert.match(await studioPage.text(), /blood/)
    const editorPage = await fetch(`${base}/app/p/owner--proj`)
    assert.match(await editorPage.text(), /blood/)
    assert.ok(!seen.includes('GET /s/abcdefghij'))
    assert.ok(!seen.includes('GET /studio'))
    assert.ok(!seen.includes('GET /app/p/owner--proj'))
  } finally {
    await close(preview)
    await close(account)
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
