import { execFileSync, spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { createPreviewServer } from './serve.mjs'

const RAIL_W = 52
const CHAT_SHARE = 0.37
const CHAT_MIN = 300
const CHAT_MAX = 1600
const GUTTER = 8
const HEADER_H = 48
const TOP_H = 44
const COMPOSER_H = 64
const DOCK_H = 80
const SCALE = 2
const CHANNEL_TOLERANCE = 8
const MENU_H = 100

const feega = path.join(import.meta.dirname, '..')
const { values: opts } = parseArgs({
  options: {
    app: { type: 'string', default: path.join(feega, 'build/desktop/app') },
    dist: { type: 'string', default: path.join(feega, 'build/web/dist') },
    dev: { type: 'string', default: 'http://127.0.0.1:4791' },
    out: { type: 'string', default: path.join(tmpdir(), 'native-diff') },
    wait: { type: 'string', default: '12000' }
  }
})

const skipFirstRun = `{
  const stored = Storage.prototype.getItem
  Storage.prototype.getItem = function (key) {
    return String(key).startsWith('feega.firstrun.done.') ? '1' : stored.call(this, key)
  }
}`

const settledDist = (home) => {
  const dist = path.join(home, 'dist')
  cpSync(opts.dist, dist, { recursive: true })
  const page = path.join(dist, 'bridge.html')
  writeFileSync(page, readFileSync(page, 'utf8').replace('<meta charset="utf-8">', `<meta charset="utf-8"><script>${skipFirstRun}</script>`))
  return dist
}

const freePort = () =>
  new Promise((done) => {
    const probe = createServer()
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => done(port))
    })
  })

const windowOf = (pid) => {
  const code = `import CoreGraphics
for w in CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as! [[String: Any]] {
  if (w["kCGWindowOwnerPID"] as! Int) != ${pid} || (w["kCGWindowLayer"] as! Int) != 0 { continue }
  let b = w["kCGWindowBounds"] as! [String: Double]
  print(w["kCGWindowNumber"] as! Int, Int(b["Width"]!), Int(b["Height"]!))
}`
  const rows = execFileSync('swift', ['-e', code], { encoding: 'utf8' }).trim().split('\n').filter(Boolean)
  const windows = rows.map((row) => row.split(' ').map(Number)).map(([id, width, height]) => ({ id, width, height })).filter((one) => one.height > MENU_H)
  return windows.sort((a, b) => b.width * b.height - a.width * a.height)[0]
}

const captureNative = async (file) => {
  const home = mkdtempSync(path.join(tmpdir(), 'native-diff-home-'))
  const port = await freePort()
  const { server } = createPreviewServer({ dir: settledDist(home), port, engine: opts.dev })
  await new Promise((done) => server.listen(port, '127.0.0.1', done))
  const app = spawn(opts.app, [], {
    stdio: 'ignore',
    env: { ...process.env, FEEGA_BRIDGE: `http://127.0.0.1:${port}/bridge.html`, FEEGA_HOME: home, FEEGA_USER_DATA: path.join(home, 'user-data') }
  })
  try {
    await sleep(+opts.wait)
    const window = windowOf(app.pid)
    if (!window) {
      throw new Error('the native app opened no window')
    }
    execFileSync('screencapture', ['-x', '-o', '-l', String(window.id), file])
    return window
  } finally {
    app.kill()
    server.closeAllConnections()
    server.close()
  }
}

const captureDev = async (file, { width, height }) => {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: SCALE, colorScheme: 'dark' })
  await page.addInitScript(skipFirstRun)
  await page.goto(opts.dev)
  for (let tick = 0; tick < +opts.wait / 1000; tick++) {
    await page.mouse.move(width / 2 + tick, height - 2)
    await sleep(1000)
  }
  await page.screenshot({ path: file })
  await browser.close()
}

const zonesOf = ({ width, height }) => {
  const chat = Math.min(Math.max(Math.round((width - RAIL_W) * CHAT_SHARE), CHAT_MIN), CHAT_MAX)
  const work = RAIL_W + chat + GUTTER
  return [
    ['rail', 0, 0, RAIL_W, height],
    ['chat header', RAIL_W, 0, chat, HEADER_H],
    ['chat body', RAIL_W, HEADER_H, chat, height - HEADER_H - COMPOSER_H],
    ['composer', RAIL_W, height - COMPOSER_H, chat, COMPOSER_H],
    ['top bar', work, 0, width - work, TOP_H],
    ['canvas', work, TOP_H, width - work, height - TOP_H - DOCK_H],
    ['dock', work, height - DOCK_H, width - work, DOCK_H]
  ]
}

const compare = async (nativeFile, devFile, diffFile, size) => {
  const width = size.width * SCALE
  const height = size.height * SCALE
  const pixels = (file) => sharp(file).resize(width, height, { fit: 'contain', position: 'left top' }).removeAlpha().raw().toBuffer()
  const [native, dev] = await Promise.all([pixels(nativeFile), pixels(devFile)])
  const painted = Buffer.alloc(native.length)
  const differs = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const at = i * 3
    differs[i] = [0, 1, 2].some((c) => Math.abs(native[at + c] - dev[at + c]) > CHANNEL_TOLERANCE) ? 1 : 0
    painted.set(differs[i] ? [255, 0, 255] : [native[at] >> 2, native[at + 1] >> 2, native[at + 2] >> 2], at)
  }
  await sharp(painted, { raw: { width, height, channels: 3 } }).png().toFile(diffFile)
  const share = ([name, x, y, w, h]) => {
    let count = 0
    for (let row = y * SCALE; row < (y + h) * SCALE; row++) {
      for (let col = x * SCALE; col < (x + w) * SCALE; col++) {
        count += differs[row * width + col]
      }
    }
    return { zone: name, x, y, w, h, different: `${((100 * count) / (w * h * SCALE * SCALE)).toFixed(2)}%` }
  }
  return [...zonesOf(size), ['total', 0, 0, size.width, size.height]].map(share)
}

mkdirSync(opts.out, { recursive: true })
const file = (name) => path.join(opts.out, `${name}.png`)
const window = await captureNative(file('native'))
await captureDev(file('dev'), window)
console.log(`window ${window.width}x${window.height}`)
console.table(await compare(file('native'), file('dev'), file('diff'), window))
console.log(opts.out)
