import { describe, expect, it } from 'vitest';
import { github } from '$lib/server/cloud-vm/github';
import { fakeGithub } from './fake-github';
import { HostPolicy } from './live-page';
import { pageFields, pagesOf } from './studio';
import { Verdict } from '@feega/site-text/match';

const SITE = { origin: 'https://cliente.com', repo: 'acme/site', branch: 'main' };
const FILES = { 'src/routes/+page.svelte': '<h1>Build faster</h1>\n<p>Welcome</p>', 'src/routes/about/+page.svelte': '<p>Welcome</p><p>We are a studio</p>', 'package.json': '{}' };
const keeper = { current: async () => 'token', renew: async () => 'token' };
const hubOf = () => github(keeper, { send: fakeGithub(FILES).send });

const page = (body: string) => new Response(`<html><body>${body}</body></html>`, { headers: { 'content-type': 'text/html' } });
const live = (pages: Record<string, string>) => async (url: URL | string) => {
  const path = new URL(String(url)).pathname;

  return path === '/sitemap.xml' ? new Response('<urlset><url><loc>https://cliente.com/team</loc></url></urlset>', { headers: { 'content-type': 'application/xml' } }) : pages[path] ? page(pages[path]) : new Response('no', { status: 404 });
};

describe('pagesOf', () => {
  it('lists the routes of the repo and of the sitemap', async () => {
    const reply = await pagesOf(hubOf(), SITE, HostPolicy.AnyHost, live({}));

    expect(reply).toEqual({ ok: true, pages: ['/', '/about', '/team'] });
  });
});

describe('pageFields', () => {
  it('maps the texts of the live page to the repo', async () => {
    const reply = await pageFields(hubOf(), SITE, '/about', HostPolicy.AnyHost, live({ '/about': '<p>Welcome</p><p>We are a studio</p>' }));

    expect(reply.ok && reply.fields.map((f) => [f.text, f.verdict])).toEqual([['Welcome', Verdict.Shared], ['We are a studio', Verdict.Editable]]);
    expect(reply.ok && reply.preview).toBe('live');
  });

  it('falls back to the texts of the route file when the page renders nothing', async () => {
    const reply = await pageFields(hubOf(), SITE, '/about', HostPolicy.AnyHost, live({ '/about': '<div id="app"></div>' }));

    expect(reply.ok && reply.preview).toBe('unavailable');
    expect(reply.ok && reply.fields.map((f) => f.text)).toEqual(['Welcome', 'We are a studio']);
  });

  it('falls back to the route file when the site refuses to be read', async () => {
    const reply = await pageFields(hubOf(), SITE, '/', HostPolicy.AnyHost, live({}));

    expect(reply.ok && reply.preview).toBe('unavailable');
    expect(reply.ok && reply.fields.map((f) => f.text)).toEqual(['Build faster', 'Welcome']);
  });
});
