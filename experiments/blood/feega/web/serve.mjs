import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.woff2': 'font/woff2', '.wgsl': 'text/plain' }
const ACCOUNT_PATHS = /^\/(api|account)\/|^\/auth\/(callback|confirm|signout)|__data\.json$/
const SOCKET_PATH = '/feega-host'
const HTTP_OK = 200
const HTTP_BAD_REQUEST = 400
const HTTP_FORBIDDEN = 403
const HTTP_NOT_FOUND = 404
const HTTP_BAD_GATEWAY = 502

function refuse(socket, code, reason = http.STATUS_CODES[code] ?? 'Error') {
  socket.end(`HTTP/1.1 ${code} ${reason}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
}

export function createPreviewServer(options = {}) {
  const dir = path.resolve(options.dir || process.argv[2] || path.join(import.meta.dirname, '../build/web/dist'))
  const port = options.port ?? +(process.argv[3] || 4790)
  const engine = new URL(options.engine || process.env.FEEGA_ENGINE || 'http://127.0.0.1:4791')
  const account = options.account ? new URL(options.account) : process.env.FEEGA_ACCOUNT ? new URL(process.env.FEEGA_ACCOUNT) : null
  const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`])
  const origins = new Set([...hosts].map((h) => `http://${h}`))

  function rewriteLocation(location, host) {
    if (!location) return undefined
    if (location.startsWith('/') && !location.startsWith('//')) return location
    try {
      const target = new URL(location, account.origin)
      if (!/^[a-z][a-z0-9+.-]*:/i.test(location) && !location.startsWith('//')) return location
      if (target.origin !== account.origin) return location
      return `http://${host}${target.pathname}${target.search}${target.hash}`
    } catch {
      return location
    }
  }

  function forAccount(q, r) {
    const host = String(q.headers.host ?? '').toLowerCase()
    const origin = String(q.headers.origin ?? '').toLowerCase()
    if (!hosts.has(host) || (origin && !origins.has(origin))) return r.writeHead(HTTP_FORBIDDEN).end()
    const headers = { ...q.headers, host: account.host, ...(origin ? { origin: account.origin } : {}) }
    if (headers.referer) headers.referer = headers.referer.replace(`http://${host}`, account.origin)
    const client = account.protocol === 'https:' ? https : http
    const up = client.request({ protocol: account.protocol, hostname: account.hostname, port: account.port || undefined, path: q.url, method: q.method, headers }, (res) => {
      const location = rewriteLocation(res.headers.location, host)
      r.writeHead(res.statusCode ?? HTTP_BAD_GATEWAY, { ...res.headers, ...(location ? { location } : {}) })
      res.pipe(r)
    })
    up.on('error', () => { if (!r.headersSent) r.writeHead(HTTP_BAD_GATEWAY); r.end() })
    q.pipe(up)
  }

  const server = http.createServer((q, r) => {
    let u
    try { u = decodeURIComponent(q.url.split('?')[0]) } catch { return r.writeHead(HTTP_BAD_REQUEST).end() }
    if (account && (!['GET', 'HEAD'].includes(q.method) || ACCOUNT_PATHS.test(u))) return forAccount(q, r)
    let f = path.join(dir, u)
    const rel = path.relative(dir, f)
    if (rel.startsWith('..') || path.isAbsolute(rel)) return r.writeHead(HTTP_FORBIDDEN).end()
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = u.startsWith('/site') ? path.join(dir, 'site/index.html') : path.join(dir, 'index.html')
    r.writeHead(HTTP_OK, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' })
    r.end(fs.readFileSync(f))
  })

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {})
    const host = String(req.headers.host ?? '').toLowerCase()
    const origin = String(req.headers.origin ?? '').toLowerCase()
    if (!hosts.has(host) || !origins.has(origin)) return refuse(socket, HTTP_FORBIDDEN)
    const pathname = new URL(req.url, `http://${host}`).pathname
    if (pathname !== SOCKET_PATH) return refuse(socket, HTTP_NOT_FOUND)
    const headers = { ...req.headers, host: engine.host, origin: engine.origin }
    const upstream = http.request({ hostname: engine.hostname, port: engine.port || 80, path: req.url, method: 'GET', headers, agent: false })
    upstream.on('upgrade', (res, up, upHead) => {
      const lines = [`HTTP/1.1 ${res.statusCode} ${res.statusMessage}`]
      for (let i = 0; i < res.rawHeaders.length; i += 2) lines.push(`${res.rawHeaders[i]}: ${res.rawHeaders[i + 1]}`)
      socket.write(`${lines.join('\r\n')}\r\n\r\n`)
      if (upHead.length) socket.write(upHead)
      if (head.length) up.write(head)
      up.pipe(socket)
      socket.pipe(up)
      up.on('error', () => socket.destroy())
      socket.on('error', () => up.destroy())
    })
    upstream.on('response', (res) => {
      res.resume()
      refuse(socket, res.statusCode, res.statusMessage)
    })
    upstream.on('error', () => refuse(socket, HTTP_BAD_GATEWAY))
    upstream.end()
  })

  return { server, port }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { server, port } = createPreviewServer()
  server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`))
}
