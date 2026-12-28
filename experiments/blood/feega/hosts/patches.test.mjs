import test from 'node:test'
import assert from 'node:assert/strict'
import { patchEditorServer, patchExtension } from './patches.mjs'

const editor = `import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { editorAsset, NEVER_CACHED } from './editor-assets';
import { panelHtml, type PanelTheme } from './panel-html';
const DARK: PanelTheme = { bodyClass: 'vscode-dark', variables: {} };
async function serve(webview: string, path: string) {
  const asset = editorAsset(path);
  if (asset) {
    const bytes = await readFile(join(webview, path)).catch(() => null);
    if (!bytes) {
      return;
    }
    response.writeHead(200, { 'content-type': asset.type, 'cache-control': asset.cache });
    response.end(bytes);
    return;
  }
  const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: randomBytes(16).toString('base64'), theme: DARK, layout: bootLayout() });
}`

const extension = `import { panelHtml } from './panel-html';
function render(panel: vscode.WebviewPanel, context: vscode.ExtensionContext) {
  const stamp = Date.now();
  const asset = (name: string) => \`\${panel.webview.asWebviewUri(vscode.Uri.joinPath(mediaOf(context), name))}?v=\${stamp}\`;
  panel.webview.html = panelHtml({ script: asset('panel.js'), style: asset('panel.css'), cspSource: panel.webview.cspSource, nonce: randomBytes(16).toString('base64'), layout: layoutFrom(vscode.workspace.getConfiguration().get<string>(SettingKey.Layout)) });
}`

test('the editor server patch serves Blood files and page', () => {
  const patched = patchEditorServer(editor)

  assert.match(patched, /from '\.\/blood-page'/)
  assert.doesNotMatch(patched, /from '\.\/panel-html'/)
  assert.match(patched, /const asset = bloodFile\(webview, path\);/)
  assert.match(patched, /const html = bloodHtml\(/)
  assert.match(patched, /type BloodTheme/)
})

test('the extension patch renders the Blood page with the editor theme', () => {
  const patched = patchExtension(extension)

  assert.match(patched, /from '\.\/blood-page'/)
  assert.doesNotMatch(patched, /from '\.\/panel-html'/)
  assert.match(patched, /panel\.webview\.html = bloodHtml\(/)
  assert.match(patched, /asWebviewUri\(mediaOf\(context\)\)\.toString\(\)/)
  assert.match(patched, /bodyClassOf/)
})

test('a patch anchor that vanished fails the build instead of shipping stale UI', () => {
  assert.throws(() => patchEditorServer('nothing here'), /editor-server/)
  assert.throws(() => patchExtension('nothing here'), /extension/)
})
