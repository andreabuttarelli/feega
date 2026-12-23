import { describe, expect, it } from 'vitest';
import { emptySaved, memorySaved } from './autosave';
import { Access, type AccessPort } from './write-access';
import { NO_WRITE_ASKED, checkWrite, markAsked } from './write-check';

const NOW = Date.UTC(2026, 11, 23, 18, 0);
const PROJECT = { id: 'p1', orgId: 'org-1' };
const install = { id: 1, owner: 'andreabuttarelli', url: 'u', contentsWrite: true, selection: 'all' as const, suspended: false };

const portOf = (installations = [install]): AccessPort => ({ installations: async () => installations, repos: async () => [] });

const ask = (store = memorySaved(), over: Partial<Parameters<typeof checkWrite>[0]> = {}) => ({ port: portOf(), repo: 'anomaliaso/anomalia-leads', store, project: PROJECT, baseSha: 'base0', nowMs: NOW, ...over });

describe('checking at open that Feega can write, before any work is done', () => {
  it('stores no-write for an organisation without an installation, so the person is told at once', async () => {
    const store = memorySaved();

    expect(await checkWrite(ask(store))).toBe(Access.NotInstalled);
    expect((await store.get('p1'))?.lastError).toBe('no-write');
  });

  it('stores nothing when the owner is covered', async () => {
    const store = memorySaved();

    expect(await checkWrite(ask(store, { repo: 'andreabuttarelli/feega' }))).toBe(Access.Allowed);
    expect(await store.get('p1')).toBeNull();
  });

  it('clears the no-write mark once the installation covers the repository, so it shows saved again', async () => {
    const store = memorySaved();
    await checkWrite(ask(store));

    await checkWrite(ask(store, { repo: 'andreabuttarelli/feega' }));

    expect((await store.get('p1'))?.lastError).toBeNull();
  });

  it('keeps the waiting mark while the owner has not approved', async () => {
    const store = memorySaved();
    await markAsked(store, PROJECT, 'base0', NOW);

    await checkWrite(ask(store));

    expect((await store.get('p1'))?.lastError).toBe(NO_WRITE_ASKED);
  });

  it('leaves any other error alone when it cannot ask GitHub', async () => {
    const store = memorySaved();
    await store.put('p1', { ...emptySaved('org-1', 'base0', NOW), lastError: 'failed:502' });

    expect(await checkWrite(ask(store, { port: null }))).toBe(Access.Unknown);
    expect((await store.get('p1'))?.lastError).toBe('failed:502');
  });

  it('does not clear an error that is not about permission', async () => {
    const store = memorySaved();
    await store.put('p1', { ...emptySaved('org-1', 'base0', NOW), lastError: 'protected' });

    await checkWrite(ask(store, { repo: 'andreabuttarelli/feega' }));

    expect((await store.get('p1'))?.lastError).toBe('protected');
  });
});

describe('the person asked the owner to install', () => {
  it('marks the row as waiting, only while permission is what is missing', async () => {
    const store = memorySaved();
    await checkWrite(ask(store));

    await markAsked(store, PROJECT, 'base0', NOW);

    expect((await store.get('p1'))?.lastError).toBe(NO_WRITE_ASKED);
  });

  it('does not hide a different error behind the waiting mark', async () => {
    const store = memorySaved();
    await store.put('p1', { ...emptySaved('org-1', 'base0', NOW), lastError: 'protected' });

    await markAsked(store, PROJECT, 'base0', NOW);

    expect((await store.get('p1'))?.lastError).toBe('protected');
  });
});
