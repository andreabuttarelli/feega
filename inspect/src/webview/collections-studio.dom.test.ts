import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import CmsSite from '@feega/cms-ui/CmsSite.svelte';
import type { CollectionsPort } from '@feega/cms-ui/collections/port';
import { Preview, type SitePort } from '@feega/cms-ui/port';
import { FieldType, Tool, type CollectionView } from '../../../packages/md-collections/src/types';

const POST = '---\ntitle: Hello\npubDate: 2024-01-02\n---\n\nBody\n';

const BLOG: CollectionView = {
  id: 'blog',
  name: 'blog',
  tool: Tool.Astro,
  dir: 'blog',
  schema: true,
  route: '/blog/{slug}',
  locales: [],
  fields: [{ key: 'title', type: FieldType.Text, required: true }, { key: 'pubDate', type: FieldType.Date, required: true }],
  entries: [{ path: 'blog/hello.md', slug: 'hello', title: 'Hello', date: '2024-01-02', draft: false, locale: null }]
};

function ports() {
  const saved: string[] = [];
  const lists = new Set<(list: CollectionView[]) => void>();
  const counts = new Set<(count: number) => void>();
  const collections: CollectionsPort = {
    watch: (handler) => (lists.add(handler), () => lists.delete(handler)),
    watchPending: (handler) => (counts.add(handler), () => counts.delete(handler)),
    refresh: () => lists.forEach((handler) => handler([BLOG])),
    read: async () => POST,
    save: async (_, text) => (saved.push(text), counts.forEach((handler) => handler(1)), { ok: true }),
    create: async () => ({ ok: false, error: 'no' }),
    remove: async () => ({ ok: true })
  };
  const none = async () => ({ ok: true as const });
  const site: SitePort = {
    pages: async () => ['/'],
    fields: async () => ({ fields: [], preview: Preview.Unavailable }),
    openPage: () => undefined,
    draft: () => undefined,
    reset: () => undefined,
    rebase: () => undefined,
    focus: () => undefined,
    onPick: () => () => undefined,
    onPage: () => () => undefined,
    drafts: async () => [],
    saveDraft: none,
    publish: async () => ({ ok: true, sha: 'abc1234' }),
    reviewer: async () => false,
    review: none,
    schedule: none,
    schedules: async () => [],
    changeSchedule: none,
    views: async () => [],
    readView: async () => ({ title: '', rows: [], total: 0 }),
    collections,
    previewBase: 'https://cliente.com'
  };

  return { site, saved };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 60));

let app: ReturnType<typeof mount> | null = null;

afterEach(() => {
  app && unmount(app);
  app = null;
  document.body.innerHTML = '';
});

describe('Studio shows Markdown collections', () => {
  it('lists the collection, opens an entry, and enables Publish after an edit', async () => {
    const { site, saved } = ports();
    app = mount(CmsSite, { target: document.body, props: { port: site } });
    await tick();

    const set = document.querySelector<HTMLElement>('[data-testid=collection-set]')!;
    expect(set.textContent).toContain('blog');
    expect(document.querySelector<HTMLButtonElement>('[data-testid=publish]')!.disabled).toBe(true);

    set.click();
    flushSync();
    document.querySelector<HTMLElement>('[data-testid=entry-row]')!.click();
    await tick();

    const title = document.querySelector<HTMLInputElement>('[data-key=title] input')!;
    title.value = 'Changed';
    title.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 700));

    expect(saved[0]).toContain('title: Changed');
    expect(document.querySelector<HTMLButtonElement>('[data-testid=publish]')!.disabled).toBe(false);
  });
});
