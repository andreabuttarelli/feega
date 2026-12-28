import { spawn } from 'node:child_process'
import { createConnection, createServer } from 'node:net'
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const blood = resolve(here, '../..')
const out = join(blood, 'feega/build/hosts/run')
const tmp = join(blood, 'feega/build/tmp')
const home = join(out, 'home')
const fixture = join(out, 'fixture')
const cli = join(blood, 'feega/build/hosts/npx/cli.cjs')
const shot = join(blood, 'ref/hosts/npx-blood.png')
const READY_MS = 120000
const STOP_MS = 20000

const freePort = () => new Promise((done, fail) => {
  const probe = createServer()
  probe.once('error', fail)
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port
    probe.close(() => done(port))
  })
})

const accepts = (port) => new Promise((done) => {
  const socket = createConnection({ host: '127.0.0.1', port })
  socket.once('connect', () => { socket.destroy(); done(true) })
  socket.once('error', () => done(false))
})

rmSync(out, { recursive: true, force: true })
mkdirSync(home, { recursive: true })
mkdirSync(tmp, { recursive: true })
cpSync(join(here, 'fixture'), fixture, { recursive: true })
const port = await freePort()
const env = { ...process.env, HOME: home, FEEGA_HOME: home, TMPDIR: tmp, TMP: tmp, TEMP: tmp, npm_config_cache: join(tmp, 'npm'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_NO_INSTALL: '1', FEEGA_STOP_ON_STDIN_END: '1' }
const child = spawn(process.execPath, [cli, fixture, '--no-open', '--port', String(port)], { cwd: fixture, env, stdio: ['pipe', 'pipe', 'pipe'] })
let log = ''
const ready = new Promise((done, fail) => {
  const timer = setTimeout(() => fail(new Error('the editor did not start')), READY_MS)
  child.stdout.on('data', (data) => {
    log += String(data)
    const match = /editor ready on (\S+)/.exec(log)
    if (match) { clearTimeout(timer); done(match[1]) }
  })
  child.stderr.on('data', (data) => { log += String(data) })
  child.once('exit', (code) => fail(new Error(`the editor exited before ready (${code})\n${log}`)))
})

let browser = null
let code = 1
try {
  const url = await ready
  const appPort = Number(/app on https?:\/\/[^:/\s]+:(\d+)/.exec(log)?.[1] ?? 0)
  console.log(`editor ${url}${appPort ? ` app ${appPort}` : ''}`)
  const require = createRequire(import.meta.url)
  const { chromium } = require('playwright')
  browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'], env: { ...env, HOME: home, TMPDIR: tmp } })
  const page = await browser.newPage({ viewport: { width: 1024, height: 720 }, deviceScaleFactor: 2 })
  page.on('console', (message) => console.log('console:', message.text().slice(0, 240)))
  page.on('pageerror', (error) => console.log('pageerror:', String(error).slice(0, 240)))
  await page.addInitScript(() => { localStorage.setItem('feega.firstrun.done.fixture', '1') })
  await page.goto(url)
  await page.waitForFunction(() => window.feegaEngine?.linked === true, null, { timeout: READY_MS })
  await page.locator('iframe[title="Live page"]').first().waitFor({ state: 'attached', timeout: READY_MS })
  const frame = await page.locator('iframe[title="Live page"]').first().contentFrame()
  await frame.locator('h1').waitFor({ state: 'attached', timeout: READY_MS })
  await page.waitForTimeout(2500)
  const skip = page.locator('#access button[aria-label="Not now"], #access-overlay button[aria-label="Not now"]').first()
  if (await skip.count()) {
    const box = await skip.boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForTimeout(1200)
  }
  const heading = await frame.locator('h1').textContent()
  const engine = await page.evaluate(() => ({ linked: window.feegaEngine.linked, name: window.feegaEngine.name, url: window.feegaEngine.url, wasm: Boolean(window.blood), csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content ?? '', frame: (() => { const f = document.querySelector('iframe[title="Live page"]'); const p = f?.parentElement; return f ? { src: f.src, fVisible: !!f.offsetWidth, pVisible: p?.style.visibility, pSize: p ? [p.style.width, p.style.height] : null } : null })() }))
  console.log(JSON.stringify({ heading, engine }))
  if (!engine.linked || !engine.wasm || !engine.name || heading !== 'Design in your codebase') throw new Error('the Blood editor did not show the fixture page')
  await page.screenshot({ path: shot })
  console.log(`shot ${shot}`)
  code = 0
} catch (error) {
  console.error(String(error.stack ?? error))
  console.error(log.slice(-4000))
} finally {
  if (browser) await browser.close().catch(() => {})
  child.stdin.end()
  const exited = new Promise((done) => child.once('exit', done))
  await Promise.race([exited, new Promise((done) => setTimeout(done, STOP_MS))])
  if (child.exitCode === null) child.kill('SIGTERM')
  const end = Date.now() + STOP_MS
  while (Date.now() < end && await accepts(port)) await new Promise((done) => setTimeout(done, 250))
  if (await accepts(port)) console.error(`editor still on ${port}`)
  process.exitCode = code
}
