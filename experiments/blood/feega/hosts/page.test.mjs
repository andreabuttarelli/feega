import test from 'node:test'
import assert from 'node:assert/strict'
import { bloodAsset, bloodHtml, contentType, safeAssetPath } from './page.mjs'

test('the Blood page carries a content security policy for wasm, frames and transport', () => {
  const html = bloodHtml({ base: 'https://file+.vscode-resource.vscode-cdn.net/ext/dist/webview/', cspSource: 'https://file+.vscode-resource.vscode-cdn.net', nonce: 'n', theme: { bodyClass: 'vscode-dark', variables: { '--vscode-foreground': '#cccccc' } } })

  assert.match(html, /script-src [^;]*'wasm-unsafe-eval'/)
  assert.match(html, /frame-src 'self' http:\/\/localhost:\* http:\/\/127\.0\.0\.1:\* https:\/\/oh\.feega\.app/)
  assert.match(html, /connect-src [^;]*ws:\/\/localhost:\* ws:\/\/127\.0\.0\.1:\*/)
  assert.match(html, /connect-src [^;]*https:\/\/file\+\.vscode-resource\.vscode-cdn\.net/)
  assert.match(html, /<base href="https:\/\/file\+\.vscode-resource\.vscode-cdn\.net\/ext\/dist\/webview\/">/)
  assert.match(html, /<script type="module" src="boot\.js"><\/script>/)
  assert.match(html, /<body class="vscode-dark">/)
  assert.match(html, /--vscode-foreground:#cccccc/)
  assert.match(html, /<div id="surface" data-capture-scroll="true">/)
  assert.doesNotMatch(html, /<script type="module">/)
})

test('the Blood page works at the root for npx', () => {
  const html = bloodHtml({ theme: { bodyClass: 'vscode-dark', variables: {} } })

  assert.match(html, /<base href="\/">/)
  assert.match(html, /script-src 'self' 'wasm-unsafe-eval'/)
  assert.match(html, /style-src 'self' 'unsafe-inline'/)
})

test('Blood files get the right media types and traversal stays out', () => {
  assert.deepEqual(bloodAsset('/surface.wasm'), { type: 'application/wasm', cache: 'no-store' })
  assert.equal(bloodAsset('/boot.js').type, 'text/javascript')
  assert.equal(bloodAsset('/ui.wgsl').type, 'text/plain')
  assert.equal(bloodAsset('/font.woff2').type, 'font/woff2')
  assert.equal(bloodAsset('/../package.json'), null)
  assert.equal(bloodAsset('/nope.exe'), null)
  assert.equal(contentType('area-add.js'), 'text/javascript')
  assert.equal(safeAssetPath('/x', '/../secret'), null)
  assert.equal(safeAssetPath('/x', '/area-add.js'), '/x/area-add.js')
})
