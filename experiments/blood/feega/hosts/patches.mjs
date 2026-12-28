import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

function replaceOnce(source, from, to, label) {
  const at = source.indexOf(from)
  if (at < 0 || source.indexOf(from, at + from.length) >= 0) throw new Error(`${label}: anchor not found exactly once`)
  return `${source.slice(0, at)}${to}${source.slice(at + from.length)}`
}

export function patchEditorServer(source) {
  let out = replaceOnce(source, `import { editorAsset, NEVER_CACHED } from './editor-assets';\nimport { panelHtml, type PanelTheme } from './panel-html';`, `import { NEVER_CACHED } from './editor-assets';\nimport { bloodFile, bloodHtml, type BloodTheme } from './blood-page';`, 'editor-server imports')
  out = replaceOnce(out, 'const DARK: PanelTheme = {', 'const DARK: BloodTheme = {', 'editor-server theme')
  out = replaceOnce(out, 'const asset = editorAsset(path);', 'const asset = bloodFile(webview, path);', 'editor-server asset')
  out = replaceOnce(out, 'const bytes = await readFile(join(webview, path)).catch(() => null);', 'const bytes = await readFile(asset.path).catch(() => null);', 'editor-server read')
  out = replaceOnce(out, `const html = panelHtml({ script: '/panel.js', style: '/panel.css', cspSource: "'self'", nonce: randomBytes(16).toString('base64'), theme: DARK, layout: bootLayout() });`, `const html = bloodHtml({ base: '/', cspSource: "'self'", nonce: randomBytes(16).toString('base64'), theme: DARK });`, 'editor-server html')
  return out
}

export function patchExtension(source) {
  let out = replaceOnce(source, `import { panelHtml } from './panel-html';`, `import { bloodHtml } from './blood-page';`, 'extension import')
  out = replaceOnce(out, `function render(panel: vscode.WebviewPanel, context: vscode.ExtensionContext) {
  const stamp = Date.now();
  const asset = (name: string) => \`\${panel.webview.asWebviewUri(vscode.Uri.joinPath(mediaOf(context), name))}?v=\${stamp}\`;
  panel.webview.html = panelHtml({ script: asset('panel.js'), style: asset('panel.css'), cspSource: panel.webview.cspSource, nonce: randomBytes(16).toString('base64'), layout: layoutFrom(vscode.workspace.getConfiguration().get<string>(SettingKey.Layout)) });
}`, `const bodyClassOf = (kind: vscode.ColorThemeKind) => {
  if (kind === vscode.ColorThemeKind.Light) return 'vscode-light';
  if (kind === vscode.ColorThemeKind.HighContrast) return 'vscode-high-contrast';
  return 'vscode-dark';
};

function render(panel: vscode.WebviewPanel, context: vscode.ExtensionContext) {
  const base = panel.webview.asWebviewUri(mediaOf(context)).toString();
  panel.webview.html = bloodHtml({ base: \`\${base}/\`, cspSource: panel.webview.cspSource, nonce: randomBytes(16).toString('base64'), theme: { bodyClass: bodyClassOf(vscode.window.activeColorTheme.kind), variables: {} } });
}`, 'extension render')
  return out
}

export function patchTree(tree, page) {
  copyFileSync(page, join(tree, 'inspect/src/host/blood-page.ts'))
  const server = join(tree, 'inspect/src/host/editor-server.ts')
  writeFileSync(server, patchEditorServer(readFileSync(server, 'utf8')))
  const extension = join(tree, 'inspect/src/host/extension.ts')
  writeFileSync(extension, patchExtension(readFileSync(extension, 'utf8')))
  const build = join(tree, 'inspect/build.mjs')
  writeFileSync(build, patchBuild(readFileSync(build, 'utf8')))
}

export function patchBuild(source) {
  let out = replaceOnce(source, "import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';", "import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';", 'build import')
  const start = out.indexOf('await vite({')
  const end = out.indexOf('\n});\n', start)
  if (start < 0 || end < 0) throw new Error('build vite block not found')
  out = `${out.slice(0, start)}await mkdir(here('dist/webview'), { recursive: true });${out.slice(end + 5)}`
  return out
}
