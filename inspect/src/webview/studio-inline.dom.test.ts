import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Studio from '@feega/cms-ui/Studio.svelte';
import { Preview, type SitePort } from '@feega/cms-ui/port';
import { Verdict } from '@feega/site-text/match';
import type { Field } from '@feega/site-text/fields';

const FIELDS: Field[] = [
  { id: 'f0', text: 'Ship faster', verdict: Verdict.Editable, places: [{ file: 'a.svelte', occurrence: 0 }], note: '' },
  { id: 'f1', text: 'Start free', verdict: Verdict.Editable, places: [{ file: 'a.svelte', occurrence: 0 }], note: '' }
];

function ports() {
  const picks = new Set<(id: string) => void>();
  const edits = new Set<(id: string, text: string) => void>();
  const saved: { original: string; text: string }[] = [];
  const focused: string[] = [];
  const published: number[] = [];
  const none = async () => ({ ok: true as const });
  const site: SitePort = {
    pages: async () => ['/'],
    fields: async () => ({ fields: FIELDS, preview: Preview.Live, roles: [{ tag: 'h1', section: 'hero' }, { tag: 'a', section: 'hero', button: true }] }),
    openPage: () => undefined,
    draft: () => undefined,
    reset: () => undefined,
    rebase: () => undefined,
    focus: (id) => void focused.push(id),
    onPick: (handler) => (picks.add(handler), () => picks.delete(handler)),
    onEdit: (handler) => (edits.add(handler), () => edits.delete(handler)),
    onPage: () => () => undefined,
    drafts: async () => saved.map((one) => ({ route: '/', original: one.original, text: one.text, by: 'me', at: new Date().toISOString(), status: 'draft' })),
    saveDraft: async (_route, original, text) => (saved.push({ original, text }), { ok: true }),
    saveSeo: none,
    publish: async () => (published.push(1), { ok: true, sha: 'abc1234' }),
    reviewer: async () => false,
    review: none,
    schedule: none,
    schedules: async () => [],
    changeSchedule: none,
    views: async () => [],
    readView: async () => ({ title: '', rows: [], total: 0 })
  };

  return { site, picks, edits, saved, focused, published };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 80));

HTMLElement.prototype.scrollIntoView = () => undefined;

let app: ReturnType<typeof mount> | null = null;

afterEach(() => {
  app && unmount(app);
  app = null;
  document.body.innerHTML = '';
});

describe('Studio fields and the preview stay in sync', () => {
  it('labels every field by what it is, never Text', async () => {
    app = mount(Studio, { target: document.body, props: { port: ports().site } });
    await settle();

    const labels = [...document.querySelectorAll('[data-field-at] label, [data-field-at] .pf-label')].map((node) => node.textContent?.trim());

    expect(labels).toEqual(expect.arrayContaining(['Hero · Heading', 'Hero · Button']));
    expect(labels).not.toContain('Text');
  });

  it('focuses the field of a text picked in the preview', async () => {
    const { site, picks } = ports();
    app = mount(Studio, { target: document.body, props: { port: site } });
    await settle();

    picks.forEach((handler) => handler('f1'));
    flushSync();

    expect(document.activeElement?.closest('[data-field-at]')?.getAttribute('data-field-at')).toBe('f1');
  });

  it('tells the preview which text is selected when a field gets focus', async () => {
    const { site, focused } = ports();
    app = mount(Studio, { target: document.body, props: { port: site } });
    await settle();

    document.querySelector<HTMLInputElement>('[data-field-at=f0] input, [data-field-at=f0] textarea')!.focus();

    expect(focused).toContain('f0');
  });

  it('saves a text edited inline in the preview as a draft, like the field does', async () => {
    const { site, edits, saved } = ports();
    app = mount(Studio, { target: document.body, props: { port: site } });
    await settle();

    edits.forEach((handler) => handler('f0', 'Ship it'));
    await settle();

    expect(saved).toEqual([{ original: 'Ship faster', text: 'Ship it' }]);
    expect(document.querySelector<HTMLInputElement>('[data-field-at=f0] input, [data-field-at=f0] textarea')!.value).toBe('Ship it');
  });
});

describe('the one Publish', () => {
  it('lives in the top bar, off until something is pending, and shows the count', async () => {
    const { site, edits } = ports();
    app = mount(Studio, { target: document.body, props: { port: site } });
    await settle();

    const buttons = document.querySelectorAll('[data-testid=publish]');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].closest('[data-testid=toolbar]')).not.toBeNull();
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);

    edits.forEach((handler) => handler('f0', 'Ship it'));
    edits.forEach((handler) => handler('f1', 'Start now'));
    await settle();

    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false);
    expect(document.querySelector('[data-testid=publish-count]')?.textContent).toBe('2');
  });

  it('publishes everything pending in one go', async () => {
    const { site, edits, published } = ports();
    app = mount(Studio, { target: document.body, props: { port: site } });
    await settle();
    edits.forEach((handler) => handler('f0', 'Ship it'));
    await settle();

    document.querySelector<HTMLButtonElement>('[data-testid=publish]')!.click();
    await settle();

    expect(published).toHaveLength(1);
  });
});
