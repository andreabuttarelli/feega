const ASSETS = '/app-panel';
const PROJECT_ORIGINS = 'https://*.feega.app';

export type PanelPage = { html: string; csp: string };

export function panelPage(nonce: string): PanelPage {
  const csp = [
    `default-src 'none'`,
    `script-src 'nonce-${nonce}'`,
    `connect-src 'self'`,
    `style-src 'self' 'unsafe-inline'`,
    `font-src 'self'`,
    `img-src 'self' data: https:`,
    `media-src 'self' data: https:`,
    `frame-src ${PROJECT_ORIGINS}`,
    `worker-src blob:`,
    `base-uri 'none'`,
    `form-action 'self'`,
    `frame-ancestors 'self'`
  ].join('; ');

  const html = `<!doctype html>
<html lang="en" data-layout="chat">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="stylesheet" href="${ASSETS}/panel.css">
<style>html,body{margin:0;background:#080808}</style>
<title>Feega</title>
</head>
<body>
<div id="app"></div>
<script type="module" nonce="${nonce}" src="${ASSETS}/shell.js"></script>
<script type="module" nonce="${nonce}" src="${ASSETS}/panel.js"></script>
</body>
</html>`;

  return { html, csp };
}
