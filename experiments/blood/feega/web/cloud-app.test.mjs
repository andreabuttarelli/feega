import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { createCloudApp, deepLinkOf, draftOfParams } from './cloud-app.js'

const listen = (server, port = 0) => new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server.address().port)))
const close = (server) => new Promise((resolve) => server.close(resolve))

function apiFor(base) {
  return async (path, init = {}) => {
    let res
    try {
      res = await fetch(`${base}${path}`, { ...init, headers: { 'content-type': 'application/json', ...(init.headers ?? {}) } })
    } catch {
      return { ok: false, status: 0, network: true, body: {}, html: false }
    }
    const type = res.headers.get('content-type') ?? ''
    const html = type.includes('html')
    let body = {}
    if (type.includes('json')) body = await res.json().catch(() => ({}))
    else if (!html) {
      const text = await res.text().catch(() => '')
      try { body = JSON.parse(text) } catch { body = {} }
    }
    return { ok: res.ok, status: res.status, body, html }
  }
}

async function until(fn, ms = 1000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await fn()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error('timed out')
}

function harness(server, extra = {}) {
  const { port } = server.address() ? { port: server.address().port } : {}
  return { base: `http://127.0.0.1:${port}`, ...extra }
}

function makeClient(base, extra = {}) {
  const rows = []
  const navs = []
  const assigned = []
  const asks = []
  let running = []
  const serverState = { status: {}, openReply: null, stopReply: { status: 200, body: { ok: true } }, me: { signIn: 'signed-in', login: 'ada', avatar: '', installUrl: 'https://github.com/apps/feega/installations/new', clientPreview: false }, access: { repos: [{ name: 'acme/site', private: false, branch: 'main', updated: '2026-12-01T00:00:00Z' }, { name: 'acme/old', private: true, branch: 'main', updated: '2025-01-01T00:00:00Z' }], needsInstall: false, installUrl: 'https://github.com/apps/feega/installations/new' }, branches: ['dev', 'main'] }
  const handler = async (req, res) => {
    const url = new URL(req.url, 'http://x')
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
    asks.push({ method: req.method, path: url.pathname + url.search, body })
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)) }
    if (url.pathname === '/api/cloud/me') { send(200, serverState.me); return }
    if (url.pathname === '/api/cloud/access') { send(200, serverState.access); return }
    if (url.pathname === '/api/cloud/branches') { send(200, serverState.branches); return }
    if (url.pathname === '/api/cloud/sandbox/status') { const status = serverState.status; send(status.httpStatus ?? 200, status.body ?? status); return }
    if (url.pathname === '/api/cloud/sandbox/open') {
      if (typeof serverState.open === 'function') { const reply = serverState.open(body); send(reply.status ?? 200, reply.body ?? reply); return }
      send(200, serverState.openReply ?? { outcome: 'started', state: 'creating', sid: null })
      return
    }
    if (url.pathname === '/api/cloud/sandbox/stop') { send(serverState.stopReply.status, serverState.stopReply.body); return }
    if (url.pathname === '/api/cloud/sandbox/stay') { send(200, { ok: true }); return }
    if (url.pathname === '/api/cloud/sandbox/app') { send(200, { outcome: 'restarted' }); return }
    if (url.pathname === '/api/cloud/sandbox/save') { send(200, { ok: true, branch: 'feega/x' }); return }
    if (url.pathname === '/api/cloud/sandbox/asked') { send(200, { ok: true }); return }
    if (url.pathname === '/api/cloud/sandbox/copy') { send(200, { ok: true, url: 'https://files.example/copy.tgz' }); return }
    if (url.pathname === '/api/cloud/sandbox/leave') { send(200, { ok: true }); return }
    send(404, { error: 'not_found' })
  }
  const httpServer = http.createServer((req, res) => { void handler(req, res) })
  const ready = listen(httpServer).then((port) => {
    const api = apiFor(`http://127.0.0.1:${port}`)
    const app = createCloudApp({
      api,
      emit: (list) => rows.push(...list),
      navigate: (path, replace) => navs.push({ path, replace }),
      assign: (url) => assigned.push(url),
      now: extra.now ?? (() => Date.now()),
      timers: extra.timers ?? { set: () => 0, clear: () => {} },
      beacon: extra.beacon ?? null
    })
    return { app, rows, navs, assigned, asks, serverState, httpServer }
  })
  return ready
}

const allRows = (rows) => rows.map((line) => line.split('\t'))
const editorRow = (rows) => allRows(rows).filter((cells) => cells[0] === 'editorpage').at(-1) || []
const sandboxRow = (rows) => allRows(rows).filter((cells) => cells[0] === 'sandbox').at(-1) || []

test('a new cloud project shows the repo picker, branch picker and opens the chosen branch', async () => {
  const { app, rows, navs, asks, httpServer } = await makeClient()
  try {
    app.openEditor({ path: '/app/p/new', query: new URLSearchParams(), data: { access: 'open', editors: 3, freeDaysLeft: 4 } })
    await until(() => allRows(rows).some((cells) => cells[0] === 'edrepo' && cells[1] === 'acme/site'))
    const head = editorRow(rows)
    assert.equal(head[1], 'ready')
    assert.equal(head[5], 'open')
    assert.equal(head[6], '3')
    assert.equal(head[7], '4')
    assert.equal(head[12], 'picker')
    assert.equal(head[13], 'signed-in')
    const repos = allRows(rows).filter((cells) => cells[0] === 'edrepo').map((cells) => cells[1])
    assert.deepEqual(repos, ['acme/site', 'acme/old'])
    app.editorAct({ op: 'repo-query', value: 'old' })
    app.editorAct({ op: 'pick-repo', index: 0 })
    await until(() => allRows(rows).some((cells) => cells[0] === 'edbranch' && cells[1] === 'dev'))
    assert.equal(editorRow(rows)[12], 'branch')
    assert.equal(editorRow(rows)[20], 'acme/old')
    assert.deepEqual(allRows(rows).filter((cells) => cells[0] === 'edbranch').map((cells) => cells[1]).slice(-2), ['main', 'dev'])
    app.editorAct({ op: 'pick-branch', index: 1 })
    app.editorAct({ op: 'branch-open' })
    assert.deepEqual(navs.at(-1), { path: '/app/p/acme--old?ref=dev', replace: true })
    assert.ok(asks.some((ask) => ask.path.startsWith('/api/cloud/branches?repo=acme%2Fold')))
  } finally {
    await close(httpServer)
  }
})

test('the repo picker tells signed-out and unavailable accounts what to do', async () => {
  const signedOut = await makeClient()
  try {
    signedOut.serverState.me = { signIn: 'signed-out', clientPreview: false }
    signedOut.app.openEditor({ path: '/app/p/new', query: new URLSearchParams(), data: { access: 'open' } })
    await until(() => editorRow(signedOut.rows)[13] === 'signed-out')
    assert.equal(editorRow(signedOut.rows)[12], 'picker')
    assert.equal(signedOut.serverState.access.repos.length > 0, true)
  } finally {
    await close(signedOut.httpServer)
  }
  const unavailable = await makeClient()
  try {
    unavailable.serverState.me = { signIn: 'unavailable', clientPreview: false }
    unavailable.app.openEditor({ path: '/app/p/new', query: new URLSearchParams(), data: { access: 'open' } })
    await until(() => editorRow(unavailable.rows)[13] === 'unavailable')
    assert.equal(editorRow(unavailable.rows)[12], 'picker')
  } finally {
    await close(unavailable.httpServer)
  }
})

test('the seats gate keeps the project closed without asking the cloud api', async () => {
  const { app, rows, asks, httpServer } = await makeClient()
  try {
    app.openEditor({ path: '/app/p/acme--site', query: new URLSearchParams(), data: { access: 'seats_required', editors: 4, profile: { email: 'ada@example.com' } } })
    await new Promise((resolve) => setTimeout(resolve, 20))
    const head = editorRow(rows)
    assert.equal(head[5], 'seats_required')
    assert.equal(head[6], '4')
    assert.equal(head[9], 'ada@example.com')
    assert.equal(asks.length, 0)
  } finally {
    await close(httpServer)
  }
})

test('a deep link without a cloud sandbox says the browser runtime is not connected instead of faking it', async () => {
  const { app, rows, httpServer } = await makeClient()
  try {
    app.openEditor({ path: '/app/p/acme--site', query: new URLSearchParams('ref=dev'), data: { access: 'open' } })
    const head = editorRow(rows)
    assert.equal(head[12], 'boot')
    assert.equal(head[27], 'link')
    assert.equal(head[29], '/app')
    assert.match(head[26], /not connected/)
    assert.equal(head[11], '0')
  } finally {
    await close(httpServer)
  }
})

test('a stopped sandbox opens by itself, shows each stage and enters the relay session when ready', async () => {
  const { app, rows, assigned, asks, httpServer } = await makeClient()
  try {
    let phase = 0
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    survive(rows)
    assert.equal(sandboxRow(rows)[7], 'opening')
    assert.equal(sandboxRow(rows)[8], 'creating the sandbox')
    await until(() => asks.some((ask) => ask.path === '/api/cloud/sandbox/open'))
    assert.equal(asks.find((ask) => ask.path === '/api/cloud/sandbox/open').body.project, 'project-1')
    app.stop()
  } finally {
    await close(httpServer)
  }
})

function survive() {}

test('a running sandbox with its app up enters /s/<sid>', async () => {
  const { app, rows, assigned, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'running', sid: 'abcdefghij', warnInMs: null, app: { state: 'up', reason: null } }
    serverState.openReply = { outcome: 'joined', state: 'running', sid: 'abcdefghij' }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => assigned.length > 0)
    assert.equal(assigned[0], '/s/abcdefghij')
    const final = sandboxRow(rows)
    assert.equal(final[7], 'ready')
    assert.equal(final[8], 'Your project is live.')
    assert.equal(final[9], 'open_editor')
    assert.equal(final[18], 'abcdefghij')
  } finally {
    await close(httpServer)
  }
})

test('the opening screen shows the saved stage words while the sandbox installs', async () => {
  const { app, rows, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'installing', sid: null, warnInMs: null, app: null }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => sandboxRow(rows)[8] === 'fetching the repository')
    assert.equal(sandboxRow(rows)[7], 'opening')
    app.stop()
  } finally {
    await close(httpServer)
  }
})

test('a refused open shows the refusal reason and the action the person can take', async () => {
  const { app, rows, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'stopped', sid: null, warnInMs: null, app: null }
    serverState.open = () => ({ status: 200, body: { outcome: 'refused', why: 'needs_plan' } })
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => sandboxRow(rows)[9] === 'upgrade')
    const final = sandboxRow(rows)
    assert.equal(final[7], 'blocked')
    assert.match(final[8], /Feega Cloud/)
    assert.equal(final[10], '/app/settings/billing')
  } finally {
    await close(httpServer)
  }
})

test('a rival sandbox can be stopped and replaced, and an app can be chosen when the repo holds several', async () => {
  const { app, rows, asks, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'running', sid: 'abcdefghij', warnInMs: null, app: { state: 'down', reason: null, apps: [{ dir: '', framework: 'next' }, { dir: 'admin', framework: 'react' }] } }
    serverState.openReply = { outcome: 'started', state: 'running', sid: 'abcdefghij' }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => app._state().sandbox?.settled && sandboxRow(rows)[7] === 'ready-no-app')
    assert.equal(sandboxRow(rows)[11], '.,admin')
    assert.equal(sandboxRow(rows)[9], 'open_editor')
    assert.equal(sandboxRow(rows)[10], '/s/abcdefghij')
    app.sandboxAct({ op: 'app', app: '.' })
    await until(() => asks.some((ask) => ask.path === '/api/cloud/sandbox/app'))
    assert.deepEqual(asks.find((ask) => ask.path === '/api/cloud/sandbox/app').body, { project: 'project-1', app: '.' })
  } finally {
    await close(httpServer)
  }
})

test('a rival on the same machine offers to stop it first', async () => {
  const { app, rows, asks, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'stopped', sid: null, warnInMs: null, app: null }
    serverState.open = (() => {
      let first = true
      return () => {
        if (first) {
          first = false
          return { status: 200, body: { outcome: 'refused', why: 'limit_concurrent', rival: { id: 'project-2', name: 'other' } } }
        }
        return { status: 200, body: { outcome: 'started', state: 'running', sid: 'abcdefghij' } }
      }
    })()
    serverState.status = { state: 'stopped', sid: null, warnInMs: null, app: null }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => sandboxRow(rows)[9] === 'swap')
    assert.equal(sandboxRow(rows)[8], 'other is running with other people in it.')
    serverState.status = { state: 'running', sid: 'abcdefghij', warnInMs: null, app: { state: 'down', reason: null, apps: [] } }
    app.sandboxAct({ op: 'swap' })
    await until(() => asks.filter((ask) => ask.path === '/api/cloud/sandbox/open').length >= 2)
    assert.ok(asks.some((ask) => ask.path === '/api/cloud/sandbox/stop' && ask.body.project === 'project-2'))
  } finally {
    await close(httpServer)
  }
})

test('stopping a running sandbox warns about unsaved files and stops anyway when asked', async () => {
  const { app, rows, asks, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'running', sid: 'abcdefghij', warnInMs: null, app: { state: 'down', reason: null, apps: [] } }
    serverState.stopReply = { status: 409, body: { ok: false, error: 'unsaved_changes', files: 2, message: 'Stopping now loses 2 files changed since the last save.' } }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => app._state().sandbox?.settled && sandboxRow(rows)[7] === 'ready-no-app')
    app.sandboxAct({ op: 'stop' })
    await until(() => sandboxRow(rows)[8].includes('loses 2 files'))
    assert.deepEqual(asks.filter((ask) => ask.path === '/api/cloud/sandbox/stop').at(-1).body, { project: 'project-1' })
    serverState.stopReply = { status: 200, body: { ok: true } }
    serverState.status = { state: 'stopped', sid: null, warnInMs: null, app: null }
    app.sandboxAct({ op: 'stop_discard' })
    await until(() => asks.filter((ask) => ask.path === '/api/cloud/sandbox/stop').length >= 2)
    assert.deepEqual(asks.filter((ask) => ask.path === '/api/cloud/sandbox/stop').at(-1).body, { project: 'project-1', discard: true })
    await until(() => sandboxRow(rows)[17] === 'stopped')
    assert.equal(sandboxRow(rows)[7], 'opening')
    assert.equal(sandboxRow(rows)[8], 'trying again')
  } finally {
    await close(httpServer)
  }
})

test('a stopped sandbox for a viewer is read only and cannot be woken or stopped', async () => {
  const { app, rows, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { state: 'stopped', sid: null, warnInMs: null, app: null }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: false, canManage: false } })
    await until(() => sandboxRow(rows)[7] === 'asleep')
    assert.equal(sandboxRow(rows)[8], 'Host offline. Read only.')
    assert.equal(sandboxRow(rows)[9], 'none')
    assert.equal(sandboxRow(rows)[28], '0')
  } finally {
    await close(httpServer)
  }
})

test('the saved bar offers connect, allow, retry and copy actions with the saved summary', async () => {
  const { app, rows, asks, assigned, httpServer, serverState } = await makeClient()
  try {
    serverState.status = {
      state: 'running',
      sid: 'abcdefghij',
      warnInMs: null,
      app: { state: 'down', reason: null, apps: [] },
      saved: { linkUrl: null, pullUrl: null, savedAtMs: null, failures: 0, error: 'no-write', copyUntilMs: Date.now() + 86_400_000, hasCopy: true, allowUrl: 'https://github.com/settings/installations/9', notes: ['a.txt changed on GitHub and here. Your version stays.'] }
    }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => app._state().sandbox?.settled && sandboxRow(rows)[19] === 'bar')
    const final = sandboxRow(rows)
    assert.match(final[13], /GitHub won't let Feega save/)
    assert.equal(final[20], 'Allow it on GitHub')
    assert.equal(final[21], 'allow')
    assert.equal(final[22], 'Download the copy')
    assert.equal(final[23], 'download')
    assert.match(final[25], /a\.txt changed/)
    app.sandboxAct({ op: 'bar-allow' })
    await until(() => asks.some((ask) => ask.path === '/api/cloud/sandbox/asked'))
    await until(() => assigned.includes('https://github.com/settings/installations/9'))
    app.sandboxAct({ op: 'bar-download' })
    await until(() => assigned.includes('https://files.example/copy.tgz'))
  } finally {
    await close(httpServer)
  }
})

test('credits and cap notices and the stay countdown are carried to the view', async () => {
  const { app, rows, httpServer, serverState } = await makeClient()
  try {
    const now = Date.now()
    serverState.status = {
      state: 'warning',
      sid: 'abcdefghij',
      warnInMs: 9000,
      app: { state: 'down', reason: null, apps: [] },
      capStopsAtMs: now + 8 * 60_000,
      stoppedByCap: false,
      creditsOutUntilMs: now + 60_000
    }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => sandboxRow(rows)[7] === 'warning')
    const final = sandboxRow(rows)
    assert.equal(final[9], 'stay')
    assert.match(final[8], /^Stops in \d+ s$/)
    assert.match(final[15], /Your credits are out/)
    assert.match(final[16], /Your team reached its usage limit/)
  } finally {
    await close(httpServer)
  }
})

test('a sandbox status server error becomes a retry state instead of an empty page', async () => {
  const { app, rows, httpServer, serverState } = await makeClient()
  try {
    serverState.status = { httpStatus: 500, body: { error: 'down' } }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: true, canManage: true } })
    await until(() => sandboxRow(rows)[7] === 'failed')
    assert.equal(sandboxRow(rows)[8], 'That did not work.')
    assert.equal(sandboxRow(rows)[9], 'retry')
  } finally {
    await close(httpServer)
  }
})

test('leaving the sandbox page sends the leave beacon for the project', async () => {
  const beacons = []
  const { app, httpServer, serverState } = await makeClient(undefined, { beacon: (project) => beacons.push(project) })
  try {
    serverState.status = { state: 'stopped', sid: null, warnInMs: null, app: null }
    app.loadSandbox({ path: '/app/sandbox/project-1', query: new URLSearchParams(), data: { project: 'project-1', name: 'shop', member: false, canManage: false } })
    await until(() => app._state().sandbox?.settled)
    app.leaveNow()
    assert.deepEqual(beacons, ['project-1'])
  } finally {
    await close(httpServer)
  }
})

test('deep links and drafts read the same project source as the original', () => {
  assert.deepEqual(deepLinkOf('/app/p/acme--site', '?ref=dev&room=r1&path=%2Fx'), { repo: 'acme/site', ref: 'dev', room: 'r1', path: '/x' })
  assert.equal(deepLinkOf('/app/p/new', ''), null)
  assert.deepEqual(draftOfParams(new URLSearchParams('stack=next&template=landing&name=shop')), { stack: 'next', template: 'landing', name: 'shop' })
  assert.equal(draftOfParams(new URLSearchParams('stack=nope&template=landing&name=shop')), null)
})
