import { describe, expect, it } from 'vitest';
import { APPS_UNREACHABLE, AppCategory, Mine, NOT_SIGNED_IN_APPS, connectedCount, connectedFirst, sectionsOf, connectUrl, filterApps, listApps, startConnect, type AppRow } from './apps';
import type { Api } from './transport/relay';

const row = (over: Partial<AppRow> = {}): AppRow => ({ slug: 'github', name: 'GitHub', description: 'Code', logo: null, category: AppCategory.Productivity, recommended: false, connected: false, ...over });

const fake = (answer: { ok?: boolean; status?: number; body: unknown }) => {
  const calls: { url: string; init: { method?: string; headers: Record<string, string>; body?: string } }[] = [];
  const api: Api = {
    base: 'https://oh.test',
    token: 't0k',
    send: async (url, init) => (calls.push({ url, init }), { ok: answer.ok ?? true, status: answer.status ?? 200, headers: new Headers(), json: async () => answer.body })
  };

  return { api, calls };
};

describe('listApps', () => {
  it('asks the account API directly, so it works with the computer off', async () => {
    const { api, calls } = fake({ body: { team: 'Acme', canManage: true, toolkits: [row()] } });
    const view = await listApps(api);

    expect(calls[0].url).toBe('https://oh.test/api/v1/apps?search=&category=all');
    expect(calls[0].init.headers.authorization).toBe('Bearer t0k');
    expect(view.toolkits).toHaveLength(1);
    expect(view.canManage).toBe(true);
  });

  it('refuses without a sign in', async () => {
    await expect(listApps(null)).rejects.toThrow(NOT_SIGNED_IN_APPS);
  });

  it('says it in plain words when the account API answers an error', async () => {
    const { api } = fake({ ok: false, status: 503, body: { error: 'apps_not_configured' } });

    await expect(listApps(api)).rejects.toThrow(APPS_UNREACHABLE);
  });
});

describe('startConnect', () => {
  it('posts the toolkit and returns the provider page', async () => {
    const { api, calls } = fake({ body: { redirectUrl: 'https://provider.test/auth' } });

    expect(await startConnect(api, 'github')).toBe('https://provider.test/auth');
    expect(calls[0].init.method).toBe('POST');
    expect(JSON.parse(calls[0].init.body!)).toEqual({ toolkit: 'github' });
  });

  it('refuses a page that is not https', () => {
    expect(connectUrl('javascript:alert(1)')).toBeNull();
    expect(connectUrl('https://x.test/a')).toBe('https://x.test/a');
  });
});

describe('connectedFirst and filterApps', () => {
  it('puts connected apps first and keeps the order otherwise', () => {
    const rows = [row({ slug: 'a' }), row({ slug: 'b', connected: true }), row({ slug: 'c' })];

    expect(connectedFirst(rows).map((one) => one.slug)).toEqual(['b', 'a', 'c']);
  });

  it('searches by name and filters by category', () => {
    const rows = [row({ slug: 'a', name: 'Figma', category: AppCategory.Design }), row({ slug: 'b', name: 'Slack', category: AppCategory.Communication })];

    expect(filterApps(rows, 'fig', AppCategory.All).map((one) => one.slug)).toEqual(['a']);
    expect(filterApps(rows, '', AppCategory.Communication).map((one) => one.slug)).toEqual(['b']);
  });
});

describe('sectionsOf', () => {
  const rows = [
    row({ slug: 'gmail', name: 'Gmail', connected: true, category: AppCategory.Communication }),
    row({ slug: 'notion', name: 'Notion', recommended: true }),
    row({ slug: 'figma', name: 'Figma', category: AppCategory.Design }),
    row({ slug: 'slack', name: 'Slack', category: AppCategory.Communication })
  ];
  const all = { search: '', category: AppCategory.All, mine: Mine.All };
  const titles = (list: ReturnType<typeof sectionsOf>) => list.map((one) => [one.title, one.rows.map((r) => r.slug)]);

  it('puts connected first, then the recommended, then the rest by category', () => {
    expect(titles(sectionsOf(rows, all))).toEqual([
      ['Connected', ['gmail']],
      ['Recommended', ['notion']],
      ['Design', ['figma']],
      ['Communication', ['slack']]
    ]);
  });

  it('shows only the connected ones when asked', () => {
    expect(titles(sectionsOf(rows, { ...all, mine: Mine.Connected }))).toEqual([['Connected', ['gmail']]]);
  });

  it('keeps one title for a chosen category', () => {
    expect(titles(sectionsOf(rows, { ...all, category: AppCategory.Communication }))).toEqual([
      ['Connected', ['gmail']],
      ['Communication', ['slack']]
    ]);
  });

  it('lists a search as one section with no title', () => {
    expect(titles(sectionsOf(rows, { ...all, search: 'l' }))).toEqual([['', ['gmail', 'slack']]]);
  });

  it('gives nothing when nothing matches', () => {
    expect(sectionsOf(rows, { ...all, search: 'zzz' })).toEqual([]);
  });
});

describe('connectedCount', () => {
  it('counts the connected apps', () => {
    expect(connectedCount([row({ connected: true }), row(), row({ connected: true })])).toBe(2);
  });
});
