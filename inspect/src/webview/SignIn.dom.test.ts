import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Browser, Problem, type SignInView } from '../messages';
import SignInDialog from './SignInDialog.svelte';
import SignInMenu from './SignInMenu.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const view = (over: Partial<SignInView> = {}): SignInView => ({ installed: [Browser.Chrome, Browser.Safari], synced: null, asked: false, problem: null, ...over });

const handlers = () => ({ onsync: vi.fn(), onskip: vi.fn(), onforget: vi.fn(), onaccess: vi.fn() });

const q = (testid: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];

function dialog(sign: SignInView, on = handlers()) {
  mounted = mount(SignInDialog, { target: document.body, props: { sign, ...on } });
  flushSync();

  return on;
}

function menu(sign: SignInView, on = handlers()) {
  mounted = mount(SignInMenu, { target: document.body, props: { sign, ...on } });
  flushSync();

  return on;
}

describe('the first-open dialog', () => {
  it('offers the installed browsers and Not now', () => {
    dialog(view({ installed: [Browser.Safari] }));

    expect(document.body.textContent).toContain('Use your browser sign-in for this app?');
    expect(q('sign-in-choice').map((b) => b.dataset.browser)).toEqual([Browser.Safari]);
    expect(q('sign-in-skip')).toHaveLength(1);
  });

  it('a choice syncs that browser and Not now skips', () => {
    const on = dialog(view());

    q('sign-in-choice')[0].click();
    q('sign-in-skip')[0].click();

    expect(on.onsync).toHaveBeenCalledWith(Browser.Chrome);
    expect(on.onskip).toHaveBeenCalled();
  });

  it('explains Full Disk Access and opens the settings pane', () => {
    const on = dialog(view({ problem: Problem.FullDiskAccess }));

    expect(q('sign-in-problem')[0].textContent).toContain('Full Disk Access');
    q('sign-in-access')[0].click();

    expect(on.onaccess).toHaveBeenCalled();
  });

  it('shows no settings button for other problems', () => {
    dialog(view({ problem: Problem.NoneForApp }));

    expect(q('sign-in-access')).toHaveLength(0);
  });
});

describe('the address bar icons', () => {
  it('draws one icon per installed main browser and marks the synced one', () => {
    menu(view({ synced: Browser.Safari }));

    expect(q('sign-in-icon').map((i) => i.dataset.browser)).toEqual([Browser.Chrome, Browser.Safari]);
    expect(q('sign-in-synced')).toHaveLength(1);
    expect(q('sign-in-icon')[1].querySelector('[data-testid="sign-in-synced"]')).not.toBeNull();
  });

  it('opens a popover that syncs, forgets and lists the other browsers', () => {
    const on = menu(view({ installed: [Browser.Chrome, Browser.Brave], synced: Browser.Chrome }));

    q('sign-in-icon')[0].click();
    flushSync();

    expect(q('sign-in-sync')[0].textContent).toBe('Sync sign-in from Chrome');
    expect(q('sign-in-forget')[0].textContent).toBe('Forget Chrome sign-in');
    expect(q('sign-in-other').map((b) => b.dataset.browser)).toEqual([Browser.Brave]);
    q('sign-in-sync')[0].click();
    q('sign-in-forget')[0].click();
    q('sign-in-other')[0].click();

    expect(on.onsync.mock.calls).toEqual([[Browser.Chrome], [Browser.Brave]]);
    expect(on.onforget).toHaveBeenCalled();
  });

  it('offers no Forget before anything is synced', () => {
    menu(view());
    q('sign-in-icon')[0].click();
    flushSync();

    expect(q('sign-in-forget')).toHaveLength(0);
  });
});
