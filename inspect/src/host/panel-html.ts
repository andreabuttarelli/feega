export type PanelAssets = { script: string; style: string; cspSource: string; nonce: string; theme?: PanelTheme };

export type PanelTheme = { bodyClass: string; variables: Record<string, string> };

const LOCAL_FRAMES = 'http://localhost:* http://127.0.0.1:*';
const PRO_PREVIEWS = 'https://oh.feega.app';
const REMOTE_MEDIA = 'https:';
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 36 228 228" fill="#FF5100"><path id="lobe" d="M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z"/><use href="#lobe" transform="rotate(90 150 150)"/><use href="#lobe" transform="rotate(180 150 150)"/><use href="#lobe" transform="rotate(270 150 150)"/></svg>';
const ICON_LINK = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(ICON_SVG)}">`;
const LOCAL_SOCKETS = 'ws://localhost:* ws://127.0.0.1:*';

const themeStyle = (theme?: PanelTheme) =>
  theme ? `<style>:root{${Object.entries(theme.variables).map(([name, value]) => `${name}:${value}`).join(';')}}</style>\n` : '';

export function panelHtml({ script, style, cspSource, nonce, theme }: PanelAssets): string {
  const csp = [
    `default-src 'none'`,
    `frame-src 'self' ${LOCAL_FRAMES} ${PRO_PREVIEWS}`,
    `connect-src 'self' ${LOCAL_SOCKETS}`,
    `script-src 'nonce-${nonce}'`,
    `worker-src blob:`,
    `style-src ${cspSource} 'unsafe-inline' https://fonts.googleapis.com`,
    `font-src ${cspSource} https://fonts.gstatic.com`,
    `img-src ${cspSource} data: ${LOCAL_FRAMES} ${REMOTE_MEDIA}`,
    `media-src ${cspSource} data: ${LOCAL_FRAMES} ${REMOTE_MEDIA}`
  ].join('; ');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${ICON_LINK}
<link rel="stylesheet" href="${style}">
${themeStyle(theme)}<title>Feega</title>
</head>
<body class="${theme?.bodyClass ?? ''}">
<div id="app"></div>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}
