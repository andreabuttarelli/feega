import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bloodFile, bloodHtml } from './page.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const blood = resolve(here, '../..')
const root = join(blood, 'feega/build/hosts/extension/dist/webview')
const shot = join(blood, 'ref/hosts/vscode-webview.png')
const READY_MS = 60000

const FAKE = `(() => {
  const KEY = '__blood_vscode_state'
  const posted = []
  window.__posted = posted
  try { localStorage.setItem('feega.firstrun.done.fixture', '1') } catch {}
  const responses = [
    { kind: 'git-branches', view: { branch: 'main' } },
    { kind: 'welcome', welcome: { phase: 'closed', scanned: false, facts: null, goals: [], steps: [], wish: '', missing: {}, apps: [], components: [], dataFiles: [] } },
    { kind: 'app', url: '', project: 'fixture', route: '/', styling: 'css', themes: [], breakpoints: { direction: 'mobile-first', points: [] }, scales: null }
  ]
  let api
  window.acquireVsCodeApi = () => {
    if (api) return api
    api = {
      postMessage(message) {
        posted.push(message)
        if (message && message.kind === 'ready') {
          setTimeout(() => { for (const one of responses) window.postMessage(one, '*') }, 10)
        }
      },
      getState() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null } },
      setState(state) { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {} }
    }
    return api
  }
})()`

const server = createServer((request, response) => {
  const url = new URL(request.url || '/', 'http://x')
  if (url.pathname === '/') {
    const origin = `http://127.0.0.1:${server.address().port}`
    const html = bloodHtml({ base: `${origin}/webview/`, cspSource: origin, theme: { bodyClass: 'vscode-dark', variables: {} } })
      .replace('<script type="module" src="boot.js"></script>', `<script src="${origin}/fake.js"></script>\n<script type="module" src="boot.js"></script>`)
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    response.end(html)
    return
  }
  if (url.pathname === '/fake.js') {
    response.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' })
    response.end(FAKE)
    return
  }
  if (url.pathname.startsWith('/webview/')) {
    const file = bloodFile(root, `/${url.pathname.slice('/webview/'.length)}`)
    if (file) {
      response.writeHead(200, { 'content-type': file.type, 'cache-control': file.cache })
      response.end(readFileSync(file.path))
      return
    }
  }
  response.writeHead(404).end()
})

await new Promise((done) => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'] })
let code = 1
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 720 }, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(origin)
  await page.waitForFunction(() => window.feegaEngine?.linked === true && Boolean(window.blood), null, { timeout: READY_MS })
  await page.waitForTimeout(200)
  const initial = await page.evaluate(() => ({
    linked: window.feegaEngine.linked,
    name: window.feegaEngine.name,
    posted: window.__posted.map((m) => m.kind),
    csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? '',
    scheme: document.documentElement.style.colorScheme
  }))
  if (!initial.linked || initial.name !== 'fixture') throw new Error(`transport failed ${JSON.stringify(initial)}`)
  if (!initial.posted.includes('ready')) throw new Error('ready was not posted')
  if (!initial.csp.includes("'wasm-unsafe-eval'") || !initial.csp.includes('frame-src')) throw new Error('csp missing wasm or frames')
  if (initial.scheme !== 'dark') throw new Error(`theme was not dark: ${initial.scheme}`)
  await page.evaluate(() => { document.body.className = 'vscode-light' })
  await page.waitForTimeout(200)
  const light = await page.evaluate(() => ({ scheme: document.documentElement.style.colorScheme, cls: document.body.className }))
  await page.evaluate(() => { document.body.className = 'vscode-dark' })
  await page.waitForTimeout(120)
  const dark = await page.evaluate(() => ({ scheme: document.documentElement.style.colorScheme, cls: document.body.className }))
  if (light.scheme !== 'light' || dark.scheme !== 'dark') throw new Error(`theme did not follow the editor: ${JSON.stringify(light)} ${JSON.stringify(dark)}`)

  const composer = page.locator('#access input[placeholder="ask Feego"], #access-overlay input[placeholder="ask Feego"]').first()
  await composer.waitFor({ timeout: READY_MS })
  await page.keyboard.press('Meta+k')
  const focused = await page.evaluate(() => ({ tag: document.activeElement?.tagName, placeholder: document.activeElement?.getAttribute?.('placeholder') }))
  if (focused.tag !== 'INPUT' || focused.placeholder !== 'ask Feego') throw new Error(`keybinding did not focus the composer: ${JSON.stringify(focused)}`)

  await page.keyboard.type('keep this draft')
  await page.waitForTimeout(1400)
  const typed = await composer.inputValue()
  if (typed !== 'keep this draft') throw new Error(`the draft did not reach the field: ${typed}`)
  await page.reload()
  await page.waitForFunction(() => window.feegaEngine?.linked === true && Boolean(window.blood), null, { timeout: READY_MS })
  await page.waitForTimeout(1400)
  const restored = await page.locator('#access input[placeholder="ask Feego"], #access-overlay input[placeholder="ask Feego"]').first().inputValue()
  if (restored !== 'keep this draft') throw new Error(`the draft was not kept across reload: ${restored}`)

  await page.evaluate(() => globalThis.feegaSend(JSON.stringify({ kind: 'open', at: { file: 'index.html', line: 1, col: 1 } })))
  await page.waitForTimeout(100)
  const opened = await page.evaluate(() => window.__posted.some((m) => m.kind === 'open' && m.at?.file === 'index.html'))
  if (!opened) throw new Error('the open-file message did not leave the webview')
  if (errors.length) throw new Error(`page errors: ${errors.join(' | ')}`)
  await page.screenshot({ path: shot })
  console.log(JSON.stringify({ linked: initial.linked, name: initial.name, ready: initial.posted.includes('ready'), csp: initial.csp.includes("'wasm-unsafe-eval'"), theme: { light: light.scheme, dark: dark.scheme }, focused, restored, opened, shot }))
  code = 0
} catch (error) {
  console.error(String(error.stack ?? error))
} finally {
  await browser.close().catch(() => {})
  server.close()
  process.exitCode = code
}
