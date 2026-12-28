import http from 'node:http'

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 4321)
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Fixture</title>
<style>
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; background: #fff; color: #111; }
  header { padding: 24px 32px; border-bottom: 1px solid #eee; }
  main { padding: 48px 32px; max-width: 720px; }
  h1 { margin: 0 0 16px; font-size: 40px; color: #111; }
  p { margin: 0 0 16px; color: #444; }
  a.button { display: inline-block; padding: 12px 20px; border-radius: 10px; background: #111; color: #fff; text-decoration: none; }
</style>
<header><strong>Blood fixture</strong></header>
<main>
  <h1>Design in your codebase</h1>
  <p>This page is served by the fixture dev server for the assembled npx package.</p>
  <a class="button" href="/about">Read more</a>
</main>
</html>`

const server = http.createServer((request, response) => {
  const path = new URL(request.url || '/', 'http://x').pathname
  if (path !== '/' && path !== '/about') {
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('not found')
    return
  }
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  response.end(path === '/about' ? html.replace('Design in your codebase', 'About the fixture') : html)
})
server.listen(port, host, () => console.log(`fixture on http://${host}:${port}`))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
process.on('SIGINT', () => server.close(() => process.exit(0)))
