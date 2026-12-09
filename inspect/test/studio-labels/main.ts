import { mount } from 'svelte';
import Studio from '@feega/cms-ui/Studio.svelte';
import '@feega/cms-ui/tokens.css';
import { fieldsOf } from '@feega/site-text/fields';
import { webPort } from '../../../src/lib/studio/web-port';

const ORIGIN = location.origin;
const SOURCE = `<section><h1>Ship faster</h1><p>Coffee roasted weekly for people who like it simple.</p><a href="/start">Start free</a></section>
<section><h2>Simple pricing</h2><h3>Hobby</h3><p>€9 / month</p><a>Choose hobby</a><h3>Studio</h3><p>€29 / month</p><a>Choose studio</a></section>`;
const sources = [{ path: 'src/routes/+page.svelte', text: SOURCE }];
const drafts: { route: string; original: string; text: string; by: string; at: string; status: string; key: string; kind: string }[] = [];
const published: string[] = [];
(window as unknown as { published: string[] }).published = published;

const answer = (body: Record<string, unknown>) => ({ status: 200, body });

async function call(path: string, init?: RequestInit) {
  const url = path.split('?')[0];
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/pages')) {
    return answer({ pages: ['/'] });
  }
  if (url.endsWith('/page')) {
    return answer({ ok: true, route: body.route, preview: 'live', fields: fieldsOf(body.texts, sources, { route: body.route }), i18n: null, seo: null });
  }
  if (url.endsWith('/drafts') && init?.method === 'PUT') {
    const at = drafts.findIndex((one) => one.route === body.route && one.original === body.original);
    const row = { route: body.route, original: body.original, text: body.text, by: 'Cleo', at: new Date().toISOString(), status: 'draft', key: body.original, kind: 'text' };
    at === -1 ? drafts.push(row) : (drafts[at] = row);
    return answer({ ok: true });
  }
  if (url.endsWith('/drafts')) {
    return answer({ ok: true, drafts, reviewer: true, now: new Date().toISOString() });
  }
  if (url.endsWith('/publish')) {
    drafts.filter((one) => one.status === 'draft').forEach((one) => published.push(`${one.original} -> ${one.text}`));
    drafts.forEach((one) => (one.status = 'published'));
    return answer({ ok: true, sha: 'abc1234def' });
  }
  if (url.endsWith('/schedules')) {
    return answer({ schedules: [] });
  }
  return answer({ ok: true, views: [], collections: [] });
}

const frameNow = () => document.querySelector('iframe');

const port = webPort({
  origin: ORIGIN,
  call,
  post: (message) => frameNow()?.contentWindow?.postMessage(message, '*'),
  listen: (handler) => {
    const hear = (event: MessageEvent) => event.source === frameNow()?.contentWindow && handler(event.data);
    window.addEventListener('message', hear);

    return () => window.removeEventListener('message', hear);
  },
  show: () => undefined,
  waitMs: 6000
});

document.addEventListener('load', (event) => event.target instanceof HTMLIFrameElement && port.loaded(), true);

const narrow = new URLSearchParams(location.search).get('layout') === 'narrow';
const { Layout } = await import('@feega/cms-ui/port');
const { createRawSnippet } = await import('svelte');

const FRAME = '<iframe title="Live site" src="/site.html" style="display:block;width:100%;height:100%;border:0" data-testid="preview-frame"></iframe>';
const preview = createRawSnippet(() => ({ render: () => `<div style="height:100%">${FRAME}</div>` }));

if (narrow) {
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;left:-2000px;width:900px;height:700px">${FRAME}</div>`);
}

port.openPage('/');
mount(Studio, { target: document.getElementById('app')!, props: { port, site: 'northwind.coffee', email: 'cleo@northwind.coffee', layout: narrow ? Layout.Narrow : Layout.Wide, ...(narrow ? { onsignout: () => undefined } : { preview }) } });
