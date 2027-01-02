import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inviteWanted, settingsStore } from './store';

const fresh = () => mkdtempSync(join(tmpdir(), 'feega-store-'));

describe('settings store', () => {
  it('keeps Feega Cloud off by default', () => {
    expect(settingsStore(fresh()).get().preferences.cloud).toBe(false);
  });

  it('remembers the Cloud preference', () => {
    const dir = fresh();
    settingsStore(dir).prefer({ cloud: true });

    expect(settingsStore(dir).get().preferences.cloud).toBe(true);
  });
});

describe('the old telemetry preference', () => {
  it('is reported when the user had turned it off', () => {
    const dir = fresh();
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ preferences: { telemetry: false } }));

    expect(settingsStore(dir).legacyTelemetryOff()).toBe(true);
    expect(settingsStore(fresh()).legacyTelemetryOff()).toBe(false);
  });
});

describe('account invite', () => {
  it('waits for a first created project', () => {
    expect(inviteWanted(settingsStore(fresh()).get(), null)).toBe(false);
  });

  it('shows after the first project until dismissed, and remembers it', () => {
    const dir = fresh();
    const store = settingsStore(dir);
    store.created();

    expect(inviteWanted(store.get(), null)).toBe(true);

    store.dismissInvite();

    expect(inviteWanted(settingsStore(dir).get(), null)).toBe(false);
  });

  it('never shows to a signed in user', () => {
    const store = settingsStore(fresh());
    store.created();

    expect(inviteWanted(store.get(), 'a@b.c')).toBe(false);
  });
});

describe('the last session', () => {
  it('reopens projects on launch by default', () => {
    expect(settingsStore(fresh()).get().preferences.reopenOnLaunch).toBe(true);
  });

  it('remembers the open folders and the active one', () => {
    const dir = fresh();
    settingsStore(dir).remember(['/a', '/b'], '/b');

    expect(settingsStore(dir).get()).toMatchObject({ openDirs: ['/a', '/b'], activeDir: '/b' });
  });
});

describe('the sidebar', () => {
  it('remembers open or closed across projects', () => {
    const dir = fresh();
    expect(settingsStore(dir).get().railOpen).toBe(false);
    settingsStore(dir).setRailOpen(true);
    expect(settingsStore(dir).get().railOpen).toBe(true);
  });
});

describe('the tabs of each project', () => {
  const tabs = { tabs: [{ id: 'home', title: 'Home', closable: true, kind: 'page' }], active: 'home' };

  it('remembers the tabs and active tab of a project with the other settings', () => {
    const dir = fresh();
    const store = settingsStore(dir);
    store.setTabs('/work/shop', tabs);

    expect(settingsStore(dir).get().projectTabs).toEqual({ '/work/shop': tabs });
  });

  it('drops the tabs of a project that is no longer open', () => {
    const dir = fresh();
    const store = settingsStore(dir);
    store.setTabs('/work/shop', tabs);
    store.setTabs('/work/blog', tabs);
    store.remember(['/work/shop'], '/work/shop');

    expect(settingsStore(dir).get().projectTabs).toEqual({ '/work/shop': tabs });
    store.setTabs('/work/shop', null);
    expect(settingsStore(dir).get().projectTabs).toEqual({});
  });
});
