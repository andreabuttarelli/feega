import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import AdminShell from './AdminShell.svelte';
import { AdminSection } from '$lib/admin/pages';

const children = createRawSnippet(() => ({ render: () => '<p data-testid="page">hello</p>' }));

const shell = (pathname: string, search = '') => render(AdminShell, { props: { pathname, search, children } }).body;
const nav = (body: string) => body.match(/<nav[^>]*data-testid="admin-nav"[\s\S]*?<\/nav>/)?.[0] ?? '';

describe('admin shell', () => {
  it('links the sixteen sections and a switch to the CRM in one nav', () => {
    const links = [...nav(shell('/app/admin/stats')).matchAll(/href="([^"]+)"[^>]*>[\s\S]*?<span class="nav-text[^"]*">([^<]+)<\/span>/g)];

    expect(links.map((match) => match[2])).toEqual(['Overview', 'Growth', 'Adoption', 'Collaboration', 'Geography', 'Realtime', 'Retention', 'Usage', 'Projects', 'Billing', 'Sandboxes', 'Traffic', 'Funnel', 'Errors', 'Sources', 'Internal devices', 'CRM']);
    expect(links[0][1]).toBe('/app/admin/stats');
    expect(links[9][1]).toBe('/app/admin/stats/billing');
  });

  it('marks only the current section', () => {
    const body = nav(shell('/app/admin/stats/retention'));

    expect(body.match(/aria-current="page"/g)).toHaveLength(1);
    expect(body).toMatch(/href="\/app\/admin\/stats\/retention"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/app\/admin\/stats\/retention"/);
  });

  it('keeps the date range when switching section', () => {
    const body = nav(shell('/app/admin/stats', '?range=custom&from=2026-10-01&to=2026-10-31&x=1'));

    expect(body).toContain('href="/app/admin/stats/usage?range=custom&amp;from=2026-10-01&amp;to=2026-10-31"');
  });

  it('has its own sidebar with a way back to the app, not the app nav', () => {
    const body = shell('/app/admin/stats');

    expect(body).toMatch(/<a[^>]*href="\/app"[^>]*data-testid="admin-back"/);
    expect(body).not.toContain('data-testid="app-nav"');
  });

  it('renders the page inside the shell', () => {
    expect(shell('/app/admin/stats')).toContain('data-testid="page"');
  });

  it('shows the crm pages and a switch back to the stats in the crm section', () => {
    const body = nav(render(AdminShell, { props: { pathname: '/app/admin/crm/contacts/abc', search: '', section: AdminSection.Crm, children } }).body);
    const links = [...body.matchAll(/href="([^"]+)"[^>]*>[\s\S]*?<span class="nav-text[^"]*">([^<]+)<\/span>/g)];

    expect(links.map((match) => match[2])).toEqual(['Today', 'Contacts', 'Pipeline', 'Influencers', 'Email templates', 'Import', 'Stats']);
    expect(links[6][1]).toBe('/app/admin/stats');
    expect(body.match(/aria-current="page"/g)).toHaveLength(1);
    expect(body).toMatch(/href="\/app\/admin\/crm\/contacts"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/app\/admin\/crm\/contacts"/);
  });
});
