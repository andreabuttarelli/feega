import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve, sep } from 'node:path'

const NEVER_CACHED = 'no-store'
const MEDIA = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript'],
  ['.css', 'text/css'],
  ['.wasm', 'application/wasm'],
  ['.woff2', 'font/woff2'],
  ['.wgsl', 'text/plain'],
  ['.json', 'application/json'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml']
])
const BLOOD_FILES = /^\/(?:[\w-]+\.(?:js|wasm|wgsl|css|woff2|json|png|svg)|LICENSE)$/
const LOCAL_FRAMES = 'http://localhost:* http://127.0.0.1:*'
const LOCAL_SOCKETS = 'ws://localhost:* ws://127.0.0.1:*'
const PRO_PREVIEWS = 'https://oh.feega.app'
const REMOTE_MEDIA = 'https:'
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 36 228 228" fill="#FF5100"><path id="lobe" d="M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z"/><use href="#lobe" transform="rotate(90 150 150)"/><use href="#lobe" transform="rotate(180 150 150)"/><use href="#lobe" transform="rotate(270 150 150)"/></svg>'
const ICON_LINK = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(ICON_SVG)}">`
const BASE_CSS = `<style>
  * { box-sizing:border-box }
  html,body { margin:0; height:100%; overflow:hidden; background:var(--vscode-editor-background,var(--feega-bg,#080808)); color:var(--vscode-foreground,var(--feega-fg,#f2f2f2)); font:15px system-ui,sans-serif }
  #surface { position:fixed; inset:0; width:100%; height:100dvh; overflow:hidden; user-select:none; touch-action:none }
  canvas { position:absolute; inset:0; width:100%; height:100% }
  #error { position:fixed; left:16px; bottom:16px; margin:0; color:#ffb6b5 }
  @font-face { font-family:'Feega Layout'; src:url(font.woff2); font-weight:300 900 }
  input { color:var(--feega-fg,#f2f2f2) !important; font-family:'Feega Layout',system-ui !important }
  .page { position:absolute; left:0; top:0; overflow:hidden; background:#fff }
  .page iframe { display:block; border:0; transform-origin:0 0 }
  #access input, #access-overlay input, #access input:focus-visible, #access-overlay input:focus-visible { outline:none !important }
</style>`

export function contentType(name) {
  return MEDIA.get(extname(name).toLowerCase()) ?? 'application/octet-stream'
}

export function safeAssetPath(root, pathname) {
  const clean = pathname.split('?')[0].split('#')[0]
  const target = resolve(root, `.${clean.startsWith('/') ? clean : `/${clean}`}`)
  const rel = relative(resolve(root), target)
  if (rel.startsWith('..') || rel === '' || rel.startsWith(`${sep}`)) return null
  return target
}

export function bloodAsset(pathname) {
  const clean = pathname.split('?')[0]
  if (!BLOOD_FILES.test(clean)) return null
  return { type: contentType(clean), cache: NEVER_CACHED }
}

export function bloodFile(root, pathname) {
  const target = safeAssetPath(root, pathname)
  if (!target || !existsSync(target) || !statSync(target).isFile()) return null
  return { path: target, type: contentType(target), cache: NEVER_CACHED }
}

export function bloodHtml({ base = '/', cspSource = "'self'", nonce = '', theme, title = 'Feega' } = {}) {
  const href = base.endsWith('/') ? base : `${base}/`
  const themeClass = theme?.bodyClass ? ` class="${theme.bodyClass}"` : ''
  const themeVars = theme?.variables && Object.keys(theme.variables).length > 0
    ? `<style>:root{${Object.entries(theme.variables).map(([name, value]) => `${name}:${value}`).join(';')}}</style>\n`
    : ''
  const csp = [
    `default-src 'none'`,
    `script-src ${cspSource}${nonce ? ` 'nonce-${nonce}'` : ''} 'wasm-unsafe-eval' blob:`,
    `style-src ${cspSource} 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src ${cspSource} https://fonts.gstatic.com`,
    `img-src ${cspSource} data: blob: ${LOCAL_FRAMES} ${REMOTE_MEDIA}`,
    `connect-src ${cspSource} ${LOCAL_SOCKETS} ${LOCAL_FRAMES} data: blob:`,
    `frame-src 'self' ${LOCAL_FRAMES} ${PRO_PREVIEWS}`,
    `worker-src blob:`,
    `media-src ${cspSource} data: blob: ${LOCAL_FRAMES} ${REMOTE_MEDIA}`
  ].join('; ')

  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<base href="${href}">
${ICON_LINK}
<title>${title}</title>
${BASE_CSS}
${themeVars}<body${themeClass}>
<div id="surface" data-capture-scroll="true">
  <canvas id="back" aria-hidden="true"></canvas>
  <canvas id="labels" aria-hidden="true"></canvas>
  <div id="access"></div>
</div>
<p id="error" role="alert" hidden></p>
<script type="module" src="boot.js"></script>
</body>
</html>`
}

export function readBloodIndex(root) {
  return readFileSync(join(root, 'index.html'), 'utf8')
}
