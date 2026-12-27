import { LayoutChoice } from '../settings';
import { PHONE_MAX_PX, PHONE_SIDEWAYS_MAX_HEIGHT_PX } from '../webview/phone';

export type PanelAssets = { script: string; style: string; cspSource: string; nonce: string; theme?: PanelTheme; layout?: LayoutChoice; rail?: boolean };

export type PanelTheme = { bodyClass: string; variables: Record<string, string> };

const LOCAL_FRAMES = 'http://localhost:* http://127.0.0.1:*';
const PRO_PREVIEWS = 'https://oh.feega.app';
const REMOTE_MEDIA = 'https:';
const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="36 36 228 228" fill="#FF5100"><path id="lobe" d="M61.87 142.25A57 57 0 1 1 136.13 142.25A69.5 69.5 0 0 0 61.87 142.25Z"/><use href="#lobe" transform="rotate(90 150 150)"/><use href="#lobe" transform="rotate(180 150 150)"/><use href="#lobe" transform="rotate(270 150 150)"/></svg>';
const ICON_LINK = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(ICON_SVG)}">`;
const LOCAL_SOCKETS = 'ws://localhost:* ws://127.0.0.1:*';

const themeStyle = (theme?: PanelTheme) =>
  theme ? `<style>:root{${Object.entries(theme.variables).map(([name, value]) => `${name}:${value}`).join(';')}}</style>\n` : '';

const PHONE_SCREEN = `(max-width:${PHONE_MAX_PX}px),(max-height:${PHONE_SIDEWAYS_MAX_HEIGHT_PX}px) and (pointer:coarse)`;
const BOOT_STYLE = `<style>html[data-layout=chat],html[data-layout=chat] body{margin:0;background:#080808}#boot-shell{display:grid;grid-template-columns:max(300px,37%) minmax(0,1fr);gap:12px;box-sizing:border-box;height:100vh;padding:12px 12px 12px var(--boot-rail,12px)}#boot-shell .boot-chat{border-radius:22px;background:#1c1c1c}#boot-shell .boot-view{display:grid;place-items:center;border-radius:22px;background:#161616}#boot-shell .boot-dot{width:14px;height:14px;border-radius:50%;background:#ff5100;animation:boot-pulse 1s ease-in-out infinite alternate}@keyframes boot-pulse{from{opacity:.25}to{opacity:1}}@media ${PHONE_SCREEN}{#boot-shell{grid-template-columns:minmax(0,1fr);padding:0}#boot-shell .boot-chat{display:none}#boot-shell .boot-view{border-radius:0;background:none}}</style>
`;
const RAIL_ROOM = '<style>:root{--boot-rail:52px}</style>';
const BOOT_SHELL = '<div id="boot-shell"><div class="boot-chat"></div><div class="boot-view"><div class="boot-dot"></div></div></div>';

export function panelHtml({ script, style, cspSource, nonce, theme, layout = LayoutChoice.Classic, rail = false }: PanelAssets): string {
  const chat = layout === LayoutChoice.Chat;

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
<html lang="en" data-layout="${layout}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${ICON_LINK}
<link rel="stylesheet" href="${style}">
${themeStyle(theme)}${chat && rail ? RAIL_ROOM : ''}${chat ? BOOT_STYLE : ''}<title>Feega</title>
</head>
<body class="${theme?.bodyClass ?? ''}">
<div id="app">${chat ? BOOT_SHELL : ''}</div>
<script type="module" nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}
