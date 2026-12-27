import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { join, extname } from 'node:path'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const [dir, out, w = '420', h = '300', script = ''] = process.argv.slice(2)
const T = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.wgsl': 'text/plain' }
const srv = createServer((q, r) => { const n = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; const p = join(dir, n); if (!existsSync(p)) { r.writeHead(404).end(); return } r.writeHead(200, { 'content-type': T[extname(n)] ?? 'text/plain' }); r.end(readFileSync(p)) })
await new Promise((d) => srv.listen(0, '127.0.0.1', d))
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal', '--ignore-gpu-blocklist'] })
const pg = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2 })
pg.on('console', (m) => console.log('console:', m.text().slice(0, 300)))
pg.on('pageerror', (e) => console.log('pageerror:', String(e).slice(0, 300)))
await pg.goto(`http://127.0.0.1:${srv.address().port}/`)
await pg.waitForTimeout(2500)
if (script) await (await import(script)).default(pg)
await pg.screenshot({ path: out })
console.log('webgpu', await pg.evaluate(() => !!navigator.gpu))
await b.close(); srv.close()
