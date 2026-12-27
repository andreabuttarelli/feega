import http from 'node:http';import fs from 'node:fs';import path from 'node:path'
const dir = path.resolve(process.argv[2] || path.join(import.meta.dirname, '../build/web/dist')), port = +(process.argv[3] || 4790)
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.woff2': 'font/woff2', '.wgsl': 'text/plain' }
http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(dir, u); if (!f.startsWith(dir)) return r.writeHead(403).end()
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = u.startsWith('/site') ? path.join(dir, 'site/index.html') : path.join(dir, 'index.html')
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(fs.readFileSync(f)) }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
