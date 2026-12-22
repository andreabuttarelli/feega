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

const saved: string[] = [];

function portWith(read: CollectionsPort['read']): CollectionsPort {
  return { watch: () => () => undefined, refresh: () => undefined, read, save: async (_, text) => (saved.push(text), { ok: true }), create: async () => ({ ok: false, error: 'no' }), remove: async () => ({ ok: true }) };
}

let app: ReturnType<typeof mount> | null = null;

afterEach(() => {
  saved.length = 0;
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

describe('EntryEditor list of objects', () => {
  const SAVE_WAIT_MS = 700;
  const WITH_SOURCES: CollectionView = { ...BLOG, fields: [...BLOG.fields, { key: 'sources', type: FieldType.Rows, required: false }] };
  const TEXT = '---\ntitle: Hello\nsources:\n  - title: "A"\n    url: "a.dev"\n    year: 2024\n  - title: "B"\n    url: "b.dev"\n    year: 2021\n---\n\nBody\n';
  const rows = () => [...document.querySelectorAll<HTMLElement>('[data-key=sources] [data-testid=row]')];
  const click = async (selector: string, at = 0) => {
    document.querySelectorAll<HTMLButtonElement>(selector)[at].click();
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS));
  };

  it('shows one sub-form per item with one input per key, not a flat string', async () => {
    open(portWith(async () => TEXT), WITH_SOURCES);
    await settle();

    expect(rows()).toHaveLength(2);
    expect([...rows()[0].querySelectorAll('input')].map((one) => one.value)).toEqual(['A', 'a.dev', '2024']);
  });

  it('saves a cell edit changing only that line', async () => {
    open(portWith(async () => TEXT), WITH_SOURCES);
    await settle();
    const input = rows()[1].querySelector<HTMLInputElement>('[data-cell=year]')!;
    input.value = '2022';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS));

    expect(saved.at(-1)).toBe(TEXT.replace('year: 2021', 'year: 2022'));
  });

  it('adds, moves and removes rows', async () => {
    open(portWith(async () => TEXT), WITH_SOURCES);
    await settle();

    await click('[data-key=sources] [data-testid=row-add]');
    expect(rows()).toHaveLength(3);
    expect(saved.at(-1)).toContain('  - title: ""\n    url: ""\n    year: ""');

    await click('[data-key=sources] [data-testid=row-down]', 0);
    expect(saved.at(-1)!.indexOf('"B"')).toBeLessThan(saved.at(-1)!.indexOf('"A"'));

    await click('[data-key=sources] [data-testid=row-remove]', 0);
    expect(rows()).toHaveLength(2);
  });
});

describe('EntryEditor failed save', () => {
  it('keeps what was typed, says it is not saved and tries again', async () => {
    const writes: string[] = [];
    let failures = 1;
    const port = { ...portWith(async () => POST), save: async (_: string, text: string) => (failures-- > 0 ? { ok: false as const, error: 'Disk is busy' } : (writes.push(text), { ok: true as const })) };
    open(port);
    await settle();

    const input = document.querySelector<HTMLInputElement>('[data-key=title] input')!;
    input.value = 'Typed';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    await new Promise((resolve) => setTimeout(resolve, 700));

    expect(document.querySelector('[data-testid=entry-status]')!.textContent).toBe('Not saved');
    expect(document.querySelector<HTMLInputElement>('[data-key=title] input')!.value).toBe('Typed');

    await new Promise((resolve) => setTimeout(resolve, 3500));

    expect(writes.at(-1)).toContain('Typed');
    expect(document.querySelector('[data-testid=entry-status]')!.textContent).toBe('Saved');
  });
});
