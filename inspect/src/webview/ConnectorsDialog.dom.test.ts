import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppCategory, AppsStep, type AppToolkit, type AppsView } from '../host/apps-view';
import ConnectorsDialog from './ConnectorsDialog.svelte';
import { connectors } from './connectors.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  connectors.search = '';
  connectors.category = AppCategory.All;
});

const app = (slug: string, over: Partial<AppToolkit> = {}): AppToolkit => ({ slug, name: slug, description: `${slug} app`, logo: null, category: AppCategory.More, recommended: false, connected: false, ...over });

const READY: AppsView = { step: AppsStep.Ready, team: 'Acme', canManage: true, toolkits: [app('notion', { recommended: true, connected: true }), app('zapier')] };

function show(view: AppsView | null) {
  const on = { onsignin: vi.fn(), onlist: vi.fn(), onconnect: vi.fn(), ondisconnect: vi.fn(), onclose: vi.fn() };
  mounted = mount(ConnectorsDialog, { target: document.body, props: { view, ...on } });
  flushSync();

  return on;
}

const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const pick = (id: string) => all(id)[0];

describe('Connect apps dialog', () => {
  it('lists the apps in sections with the connected count and asks the host for the list', () => {
    const on = show(READY);

    expect(document.body.textContent).toContain('Connect apps');
    expect(pick('connectors-count').textContent).toContain('1 connected');
    expect(document.body.textContent).toContain('Recommended');
    expect(all('connectors-row').map((row) => row.dataset.slug)).toEqual(['notion', 'zapier']);
    expect(on.onlist).toHaveBeenCalledWith({ search: '', category: AppCategory.All });
  });

  it('connects an app that is not connected and disconnects one that is', () => {
    const on = show(READY);
    const [notion, zapier] = all('connectors-toggle');

    zapier.click();
    notion.click();

    expect(on.onconnect).toHaveBeenCalledWith('zapier');
    expect(on.ondisconnect).toHaveBeenCalledWith('notion', { search: '', category: AppCategory.All });
  });

  it('filters by the chip chosen', () => {
    const on = show(READY);

    all('connectors-chip').find((chip) => chip.dataset.category === AppCategory.Analytics)!.click();

    expect(on.onlist).toHaveBeenLastCalledWith({ search: '', category: AppCategory.Analytics });
  });

  it('asks to sign in when signed out', () => {
    const on = show({ step: AppsStep.SignedOut, team: null, canManage: false, toolkits: [] });

    pick('connectors-signin').click();

    expect(on.onsignin).toHaveBeenCalled();
    expect(all('connectors-row')).toEqual([]);
  });

  it('lists again while the browser sign-in is pending', () => {
    vi.useFakeTimers();
    const on = show({ step: AppsStep.SignedOut, team: null, canManage: false, toolkits: [] });
    on.onlist.mockClear();

    pick('connectors-signin').click();
    flushSync();
    vi.advanceTimersByTime(3000);
    vi.useRealTimers();

    expect(on.onlist).toHaveBeenCalled();
  });

  it('keeps a viewer from connecting', () => {
    show({ ...READY, canManage: false });

    expect(all('connectors-toggle').every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
  });
});
