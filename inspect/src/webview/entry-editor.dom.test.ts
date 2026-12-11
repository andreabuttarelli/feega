import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import EntryEditor from '@feega/cms-ui/collections/EntryEditor.svelte';
import type { CollectionsPort } from '@feega/cms-ui/collections/port';
import { FieldType, Tool, type CollectionView } from '../../../packages/md-collections/src/types';

const POST = '---\ntitle: Hello\n---\n\nBody\n';
const SETTLE_MS = 30;

const BLOG: CollectionView = {
  id: 'blog',
  name: 'blog',
  tool: Tool.Plain,
  dir: 'blog',
  schema: false,
  route: null,
  locales: [],
  fields: [{ key: 'title', type: FieldType.Text, required: true }],
  entries: []
};

const ENTRY = { path: 'blog/hello.md', slug: 'hello', title: 'Hello', date: '', draft: null, locale: null };

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

function portWith(read: CollectionsPort['read']): CollectionsPort {
  return { watch: () => () => undefined, refresh: () => undefined, read, save: async () => ({ ok: true }), create: async () => ({ ok: false, error: 'no' }), remove: async () => ({ ok: true }) };
}

let app: ReturnType<typeof mount> | null = null;

afterEach(() => {
  app && unmount(app);
  app = null;
  document.body.innerHTML = '';
});

const open = (port: CollectionsPort, collection: CollectionView = BLOG) => (app = mount(EntryEditor, { target: document.body, props: { port, collection, entry: ENTRY, previewBase: null, onclose: () => undefined, ondeleted: () => undefined } }));

describe('EntryEditor while loading', () => {
  it('shows skeleton rows, not the word Loading, until the text arrives', async () => {
    open(portWith(() => new Promise(() => undefined)));
    await settle();

    expect(document.querySelector('[data-testid=entry-skeleton]')).not.toBeNull();
    expect(document.body.textContent).not.toContain('Loading');
  });

  it('shows the error with a retry that reads again', async () => {
    let calls = 0;
    open(portWith(async () => (calls += 1) === 1 ? Promise.reject(new Error('The editor did not answer')) : POST));
    await settle();

    expect(document.querySelector('[data-testid=entry-error]')!.textContent).toContain('The editor did not answer');
    expect(document.querySelector('[data-testid=entry-skeleton]')).toBeNull();

    document.querySelector<HTMLButtonElement>('[data-testid=entry-retry]')!.click();
    flushSync();
    await settle();

    expect(calls).toBe(2);
    expect(document.querySelector('[data-testid=entry-fields]')).not.toBeNull();
  });
});

describe('EntryEditor image field', () => {
  const WITH_IMAGE: CollectionView = { ...BLOG, fields: [...BLOG.fields, { key: 'image', type: FieldType.Image, required: false }] };
  const TEXT = '---\ntitle: Hello\nimage: "/images/wiki/a.webp"\n---\n\nBody\n';
  const SHOWN = 'data:image/webp;base64,AAAA';

  it('shows the thumbnail the host resolved from the project folder', async () => {
    const asked: string[] = [];
    open({ ...portWith(async () => TEXT), image: async (src) => (asked.push(src), SHOWN) }, WITH_IMAGE);
    await settle();

    expect(asked).toEqual(['/images/wiki/a.webp']);
    expect(document.querySelector<HTMLImageElement>('[data-key=image] img')!.getAttribute('src')).toBe(SHOWN);
  });

  it('shows no thumbnail when the host cannot find the file', async () => {
    open({ ...portWith(async () => TEXT), image: async () => null }, WITH_IMAGE);
    await settle();

    expect(document.querySelector('[data-key=image] img')).toBeNull();
  });
});
