import { mount } from 'svelte';
import Studio from '@feega/cms-ui/Studio.svelte';
import '@feega/cms-ui/tokens.css';
import { commitEdits } from '@feega/site-text/service';
import { seoOf } from '@feega/site-text/seo/index';
import { isSeoOriginal } from '@feega/site-text/seo/drafts';
import { webPort } from '../../../src/lib/studio/web-port';

const ORIGIN = 'https://northwind.coffee';
const repo: Record<string, string> = {
  'package.json': '{"devDependencies":{"@sveltejs/kit":"2.0.0"}}',
  'src/routes/+layout.svelte': '<svelte:head>\n  <meta name="description" content="Northwind roasts coffee for people who like it simple." />\n</svelte:head>\n\n<slot />\n',
  'src/routes/+page.svelte': '<h1>Plan your launch</h1>\n',
  'src/routes/about/+page.svelte': '<svelte:head>\n  <title>About Northwind</title>\n</svelte:head>\n\n<h1>About</h1>\n'
};
const drafts: { route: string; original: string; text: string; by: string; at: string; status: string; key: string; kind: string }[] = [];
const sources = () => Object.entries(repo).map(([path, text]) => ({ path, text }));
(window as unknown as { repo: typeof repo }).repo = repo;

const answer = (body: Record<string, unknown>) => ({ status: 200, body });

async function call(path: string, init?: RequestInit) {
  const url = path.split('?')[0];
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/pages')) {
    return answer({ pages: ['/', '/about'] });
  }
  if (url.endsWith('/page')) {
    return answer({ ok: true, route: body.route, preview: 'unavailable', fields: [], i18n: null, seo: seoOf(sources(), body.route) });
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
    const seo = [...new Set(drafts.filter((one) => isSeoOriginal(one.original) && one.status === 'draft').map((one) => one.route))];
    const { seoChangesOf } = await import('@feega/site-text/seo/drafts');
    const plans = seo.map((route) => ({ route, changes: seoChangesOf(drafts.filter((one) => one.route === route && one.status === 'draft')) }));
    const memory = { head: async () => 'h', files: async () => sources(), commit: async (files: { path: string; text: string }[]) => (files.forEach((file) => (repo[file.path] = file.text)), 'sha1') };
    const out = await commitEdits(memory, [], undefined, undefined, plans);
    drafts.forEach((one) => (one.status = 'published'));
    return answer(out.ok ? { ok: true, sha: out.sha } : { ok: false, error: 'refused' });
  }
  if (url.endsWith('/schedules')) {
    return answer({ schedules: [] });
  }
  if (url.endsWith('/views')) {
    return answer({ views: [] });
  }
  return answer({ ok: true });
}

const port = webPort({ origin: ORIGIN, call, post: () => undefined, listen: () => () => undefined, show: () => undefined, waitMs: 50 });
mount(Studio, { target: document.getElementById('app')!, props: { port, site: 'northwind.coffee', email: 'cleo@northwind.coffee' } });
