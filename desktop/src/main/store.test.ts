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

describe('the retired shell onboarding', () => {
  it('keeps no onboarded flag in the settings', () => {
    expect(settingsStore(fresh()).get()).not.toHaveProperty('onboarded');
  });

  it('reports a finished one from the old settings until retired', () => {
    const dir = fresh();
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ onboarded: true }));
    const store = settingsStore(dir);

    expect(store.legacyOnboarded()).toBe(true);
    store.retireOnboarded();

    expect(settingsStore(dir).legacyOnboarded()).toBe(false);
  });

  it('counts an install that already opened projects as finished', () => {
    const dir = fresh();
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ recents: [{ dir: '/a', at: 1 }] }));

    expect(settingsStore(dir).legacyOnboarded()).toBe(true);
  });
});
