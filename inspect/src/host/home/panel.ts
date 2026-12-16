import type { Landing } from '../landing-server';

export type PanelRoute = 'model' | 'open' | 'create' | 'migrate' | 'migrate-progress' | 'pick';

export type PanelRequest = { id: number; route: PanelRoute; body: unknown };

export type PanelReply = { id: number; result: unknown };

export type PanelDeps = { landing: Landing; pickFolder: () => Promise<string | null> };

export type PanelAssets = { script: string; styles: string[]; cspSource: string; nonce: string };

const API = '/home/api/';

const LANDING_CALLS: Record<Exclude<PanelRoute, 'pick'>, { method: string; path: string }> = {
  model: { method: 'GET', path: `${API}model` },
  open: { method: 'POST', path: `${API}open` },
  create: { method: 'POST', path: `${API}create` },
  migrate: { method: 'POST', path: `${API}migrate` },
  'migrate-progress': { method: 'POST', path: `${API}migrate-progress` }
};

export const homeRequests = ({ landing, pickFolder }: PanelDeps) => async ({ id, route, body }: PanelRequest): Promise<PanelReply> => {
  if (route === 'pick') {
    return { id, result: await pickFolder() };
  }

  const reply = await landing.call({ ...LANDING_CALLS[route], body });

  return { id, result: reply.body };
};

export function homePanelHtml({ script, styles, cspSource, nonce }: PanelAssets): string {
  const csp = [`default-src 'none'`, `script-src 'nonce-${nonce}'`, `style-src ${cspSource}`, `font-src ${cspSource}`, `img-src ${cspSource} data:`].join('; ');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
${styles.map((href) => `<link rel="stylesheet" href="${href}">`).join('\n')}
<title>Feega</title>
</head>
<body>
<header id="bar" class="tab-bar"></header>
<main id="main"></main>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}
