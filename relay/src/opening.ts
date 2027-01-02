export const OPENING_PATH = '/__feega/opening';
export const OPENING_ASK_PATH = '/__feega/ask';
export const OPENING_PICTURE_PATH = '/__feega/picture';
export const OPENING_TTL_S = 60;
export const MAX_ASK_BYTES = 256 * 1024;
export const MAX_PICTURE_BYTES = 4 * 1024 * 1024;

export type PanelAsset = { type: string; cache: string };

const HTTP_NOT_FOUND = 404;
const NEVER_CACHED = 'no-store';
const SCRIPT = 'text/javascript';
const STYLE = 'text/css';
const FONT = 'font/woff2';
const CHUNK = /^\/panel-chunks\/[\w-]+\.(js|css|woff2)$/;

const CHUNK_TYPES: Record<string, string> = {
  js: SCRIPT,
  css: STYLE,
  woff2: FONT
};

const FIXED = new Map<string, PanelAsset>([
  ['/panel.js', { type: SCRIPT, cache: NEVER_CACHED }],
  ['/panel.css', { type: STYLE, cache: NEVER_CACHED }]
]);

const DARK_VARS = {
  '--vscode-editor-background': '#1e1e1e',
  '--vscode-sideBar-background': '#181818',
  '--vscode-foreground': '#cccccc',
  '--vscode-panel-border': '#2b2b2b',
  '--vscode-font-family': 'system-ui, -apple-system, sans-serif'
};

const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 36 228 228" fill="#FF5100"><path id="lobe" d="M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z"/><use href="#lobe" transform="rotate(90 150 150)"/><use href="#lobe" transform="rotate(180 150 150)"/><use href="#lobe" transform="rotate(270 150 150)"/></svg>';
const ICON_LINK = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(ICON_SVG)}">`;
const PHONE_SCREEN = '(max-width:767px),(max-height:500px) and (pointer:coarse)';
const BOOT_STYLE = `<style>html[data-layout=chat],html[data-layout=chat] body{margin:0;background:#080808}#boot-shell{display:grid;grid-template-columns:max(300px,37%) minmax(0,1fr);gap:12px;box-sizing:border-box;height:100vh;padding:12px}#boot-shell .boot-chat{border-radius:22px;background:#1c1c1c}#boot-shell .boot-view{display:grid;place-items:center;border-radius:22px;background:#161616}#boot-shell .boot-dot{width:14px;height:14px;border-radius:50%;background:#ff5100;animation:boot-pulse 1s ease-in-out infinite alternate}@keyframes boot-pulse{from{opacity:.25}to{opacity:1}}@media ${PHONE_SCREEN}{#boot-shell{grid-template-columns:minmax(0,1fr);padding:0}#boot-shell .boot-chat{display:none}#boot-shell .boot-view{border-radius:0;background:none}}</style>`;
const BOOT_SHELL = '<div id="boot-shell"><div class="boot-chat"></div><div class="boot-view"><div class="boot-dot"></div></div></div>';
const THEME_STYLE = `<style>:root{${Object.entries(DARK_VARS).map(([name, value]) => `${name}:${value}`).join(';')}}</style>`;

export const panelAsset = (path: string): PanelAsset | null => {
  const fixed = FIXED.get(path);
  if (fixed) {
    return fixed;
  }

  const match = CHUNK.exec(path);
  if (!match) {
    return null;
  }

  return { type: CHUNK_TYPES[match[1]], cache: NEVER_CACHED };
};

export const isPanelPath = (path: string): boolean => path === '/' || panelAsset(path) !== null;

export const lacksPiece = (path: string, status: number): boolean => status === HTTP_NOT_FOUND && CHUNK.test(path);

export const freshNonce = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);

  return btoa(String.fromCharCode(...bytes));
};

export const OPENING_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'origin-agent-cluster': '?1',
  'content-security-policy': "frame-ancestors 'self' https://oh.feega.app",
  'x-feega-server': 'editor',
  'cache-control': NEVER_CACHED
};

export function openingHtml(nonce: string): string {
  const csp = [
    `default-src 'none'`,
    `frame-src 'self' http://localhost:* http://127.0.0.1:* https://oh.feega.app`,
    `connect-src 'self' ws://localhost:* ws://127.0.0.1:*`,
    `script-src 'nonce-${nonce}'`,
    `worker-src blob:`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src 'self' https://fonts.gstatic.com`,
    `img-src 'self' data: http://localhost:* http://127.0.0.1:* https:`,
    `media-src 'self' data: http://localhost:* http://127.0.0.1:* https:`
  ].join('; ');

  return `<!doctype html>
<html lang="en" data-layout="chat">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="feega-opening" content="1">
${ICON_LINK}
<link rel="stylesheet" href="/panel.css">
${THEME_STYLE}
${BOOT_STYLE}
<title>Feega</title>
</head>
<body class="vscode-dark">
<div id="app">${BOOT_SHELL}</div>
<script type="module" nonce="${nonce}" src="/panel.js"></script>
</body>
</html>`;
}
