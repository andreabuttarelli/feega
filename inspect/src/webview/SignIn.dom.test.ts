import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Browser, Problem, type SignInView } from '../messages';
import { DialogKind } from './sign-in-view';
import SignInDialog from './SignInDialog.svelte';
import SignInMenu from './SignInMenu.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ICONS = { [Browser.Chrome]: 'data:image/png;base64,CHROME', [Browser.Safari]: 'data:image/png;base64,SAFARI', [Browser.Firefox]: 'data:image/png;base64,FIREFOX' };

const view = (over: Partial<SignInView> = {}): SignInView => ({ installed: [Browser.Chrome, Browser.Safari], synced: null, chosen: null, asked: false, problem: null, tried: null, login: false, revision: 0, busy: null, defaultBrowser: null, icons: ICONS, ...over });

const handlers = () => ({ onsync: vi.fn(), onskip: vi.fn(), onforget: vi.fn(), onaccess: vi.fn() });

const q = (testid: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)];

function dialog(sign: SignInView, on = handlers(), kind = DialogKind.First) {
  mounted = mount(SignInDialog, { target: document.body, props: { sign, kind, ...on } });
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

    expect(document.body.textContent).toContain('Use your browser sign-in?');
    expect(q('sign-in-choice').map((b) => b.dataset.browser)).toEqual([Browser.Safari]);
    expect(q('sign-in-skip')).toHaveLength(1);
  });

  it('draws each browser with its real icon', () => {
    dialog(view());

    expect(q('sign-in-choice').map((row) => row.querySelector('img')?.getAttribute('src'))).toEqual([ICONS[Browser.Chrome], ICONS[Browser.Safari]]);
  });

  it('tags only the system default browser', () => {
    dialog(view({ defaultBrowser: Browser.Safari }));

    expect(q('sign-in-default')).toHaveLength(1);
    expect(q('sign-in-default')[0].textContent).toBe('Default');
    expect(q('sign-in-choice')[1].contains(q('sign-in-default')[0])).toBe(true);
  });

  it('tags nothing when no browser is the default', () => {
    dialog(view());

    expect(q('sign-in-default')).toHaveLength(0);
  });

  it('keeps the Keychain advice in a footnote', () => {
    dialog(view());

    expect(q('sign-in-footnote')[0].textContent).toContain('Always Allow');
    expect(q('sign-in-footnote')[0].querySelector('svg')).not.toBeNull();
  });

  it('lists every detected browser as a button', () => {
    dialog(view({ installed: [Browser.Chrome, Browser.Safari, Browser.Firefox, Browser.Brave, Browser.Opera] }));

    expect(q('sign-in-choice').map((b) => b.dataset.browser)).toEqual([Browser.Chrome, Browser.Safari, Browser.Firefox, Browser.Brave, Browser.Opera]);
  });

  it('says the page asks to sign in when a login page opened it', () => {
    dialog(view({ login: true }));

    expect(q('sign-in-heading')[0].textContent).toBe('This page asks you to sign in');
  });

  it('tells where to sign in when the chosen browser has no session', () => {
    dialog(view({ chosen: Browser.Firefox, asked: true, problem: Problem.NoneForApp, tried: { browser: Browser.Firefox, origin: 'http://localhost:3000' } }), handlers(), DialogKind.Problem);

    expect(q('sign-in-heading')[0].textContent).toBe('Sign in to http://localhost:3000 in Firefox first');
  });

  it('tells to choose Always Allow in the Keychain prompt', () => {
    dialog(view());

    expect(document.body.textContent).toContain('Always Allow');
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

  it('shows real icons and the default tag in the popover rows', () => {
    menu(view({ installed: [Browser.Chrome, Browser.Safari, Browser.Firefox, Browser.Brave], defaultBrowser: Browser.Chrome }));

    expect(q('sign-in-icon').map((i) => i.querySelector('img')?.getAttribute('src'))).toEqual([ICONS[Browser.Chrome], ICONS[Browser.Safari], ICONS[Browser.Firefox]]);
    q('sign-in-icon')[0].click();
    flushSync();

    expect(q('sign-in-sync')[0].querySelector('img')?.getAttribute('src')).toBe(ICONS[Browser.Chrome]);
    expect(q('sign-in-sync')[0].querySelector('[data-testid="sign-in-default"]')).not.toBeNull();
  });

  it('opens a popover that syncs and forgets', () => {
    const on = menu(view({ synced: Browser.Chrome }));

    q('sign-in-icon')[0].click();
    flushSync();

    expect(q('sign-in-sync')[0].getAttribute('aria-label')).toBe('Sync sign-in from Chrome');
    expect(q('sign-in-forget')[0].textContent).toBe('Forget Chrome sign-in');
    q('sign-in-sync')[0].click();
    q('sign-in-forget')[0].click();

    expect(on.onsync).toHaveBeenCalledWith(Browser.Chrome);
    expect(on.onforget).toHaveBeenCalled();
  });

  it('shows three icons at most and a chevron for the rest', () => {
    const on = menu(view({ installed: [Browser.Chrome, Browser.Safari, Browser.Firefox, Browser.Brave, Browser.Arc], synced: Browser.Arc }));

    expect(q('sign-in-icon').map((i) => i.dataset.browser)).toEqual([Browser.Chrome, Browser.Safari, Browser.Firefox]);
    expect(q('sign-in-more')).toHaveLength(1);
    expect(q('sign-in-more')[0].querySelector('[data-testid="sign-in-synced"]')).not.toBeNull();
    q('sign-in-more')[0].click();
    flushSync();

    expect(q('sign-in-other').map((b) => b.dataset.browser)).toEqual([Browser.Brave, Browser.Arc]);
    q('sign-in-other')[1].click();
    expect(on.onsync).toHaveBeenCalledWith(Browser.Arc);
  });

  it('has no chevron when everything fits', () => {
    menu(view());

    expect(q('sign-in-more')).toHaveLength(0);
  });

  it('offers no Forget before anything is synced', () => {
    menu(view());
    q('sign-in-icon')[0].click();
    flushSync();

    expect(q('sign-in-forget')).toHaveLength(0);
  });
});
