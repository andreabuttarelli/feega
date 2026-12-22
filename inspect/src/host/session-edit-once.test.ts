import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const PAGE = '<main>\n  <h1>Hi</h1>\n  <p>Body</p>\n</main>\n';
const TWICE = '<main>\n  <h1>Hi</h1>\n  <h1>Hi</h1>\n  <p>Body</p>\n</main>\n';
const DUPLICATE = { kind: ToHost.Structure, op: 'duplicate', at: 'src/Page.svelte:2:3', editId: 'edit-1' } as unknown as HostMessage;
const NEVER = new Promise(() => undefined);

function project() {
  const root = mkdtempSync(join(tmpdir(), 'feega-once-'));
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), '{}');
  const file = join(root, 'src/Page.svelte');
  writeFileSync(file, PAGE);

  return { root, file, journal: join(mkdtempSync(join(tmpdir(), 'feega-journal-')), 'edits.json'), text: () => readFileSync(file, 'utf8') };
}

function host({ root, journal }: ReturnType<typeof project>, stopsAt?: ToView) {
  const sent: ViewMessage[] = [];
  let deliver: (message: HostMessage) => unknown = () => undefined;
  const platform = {
    version: '1',
    launcher: '',
    send: (message: ViewMessage) => (sent.push(message), message.kind === stopsAt ? NEVER : undefined),
    receive: (heard: (message: HostMessage) => unknown) => (deliver = heard),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    watchFiles: () => ({ dispose: () => undefined }),
    editJournalFile: journal
  } as unknown as Platform;
  inspectSession(platform, root);

  return { answered: () => sent.some((m) => m.kind === ToView.Edited), deliver: (message: HostMessage) => deliver(message), refusals: () => sent.filter((m) => m.kind === ToView.Edited && !m.ok).map((m) => (m as { reason?: string }).reason) };
}

async function killedAfterWriting() {
  const site = project();
  const stopped = host(site, ToView.Edited);
  void stopped.deliver(DUPLICATE);
  await vi.waitFor(() => expect(stopped.answered()).toBe(true), { timeout: 10_000 });
  expect(site.text()).toBe(TWICE);

  return site;
}

describe('an edit sent again after the host was killed', () => {
  it('is not written twice when it was written but not answered', async () => {
    const site = await killedAfterWriting();
    const again = host(site);

    await again.deliver(DUPLICATE);

    expect(site.text()).toBe(TWICE);
    expect(again.refusals()).toEqual([]);
  });

  it('is written when the host was killed between receiving and writing it', async () => {
    const site = await killedAfterWriting();
    writeFileSync(site.file, PAGE);

    await host(site).deliver(DUPLICATE);

    expect(site.text()).toBe(TWICE);
  });

  const withSecondFile = (site: ReturnType<typeof project>) => {
    const full = join(site.root, 'src/Other.svelte');
    writeFileSync(full, 'old');
    const kept = JSON.parse(readFileSync(site.journal, 'utf8'));
    kept.begun['edit-1'].step.push({ full, before: 'old', after: 'new' });
    writeFileSync(site.journal, JSON.stringify(kept));

    return full;
  };

  it('is finished when the host was killed after one file of two', async () => {
    const site = await killedAfterWriting();
    const other = withSecondFile(site);

    await host(site).deliver(DUPLICATE);

    expect(site.text()).toBe(TWICE);
    expect(readFileSync(other, 'utf8')).toBe('new');
  });

  it('is named when it cannot be finished', async () => {
    const site = await killedAfterWriting();
    const other = withSecondFile(site);
    chmodSync(other, 0o444);
    const again = host(site);

    await again.deliver(DUPLICATE);

    expect(again.refusals()).toEqual(['Feega stopped during "duplicate at src/Page.svelte:2:3" and could not finish it: src/Other.svelte: permission denied. Check src/Page.svelte, src/Other.svelte.']);
  });

  it('leaves a file the person emptied alone', async () => {
    const site = await killedAfterWriting();
    writeFileSync(site.file, '');
    const again = host(site);

    await again.deliver(DUPLICATE);

    expect(site.text()).toBe('');
    expect(again.refusals()).toHaveLength(1);
  });

  it('is named and left alone when the file changed meanwhile', async () => {
    const site = await killedAfterWriting();
    writeFileSync(site.file, '<main>Someone else was here</main>\n');
    const again = host(site);

    await again.deliver(DUPLICATE);

    expect(site.text()).toBe('<main>Someone else was here</main>\n');
    expect(again.refusals()).toEqual(['Feega stopped during "duplicate at src/Page.svelte:2:3" and src/Page.svelte changed since. Check it, and do the edit again if it is missing.']);
  });

  it('is named when it was never begun and no longer fits', async () => {
    const site = project();
    writeFileSync(site.file, '<p>\n</p>\n');
    const again = host(site);

    await again.deliver({ ...DUPLICATE, resent: true } as unknown as HostMessage);
    expect(again.refusals()[0]).toContain('"duplicate at src/Page.svelte:2:3" was not saved before Feega restarted');

    await again.deliver({ kind: ToHost.Ready });
    expect(again.refusals()).toHaveLength(2);
  });

  it('can still be undone', async () => {
    const site = await killedAfterWriting();
    const again = host(site);
    await again.deliver(DUPLICATE);

    await again.deliver({ kind: ToHost.Undo });

    expect(site.text()).toBe(PAGE);
  });
});

it('leaves the fields of a message alone', async () => {
  const site = project();
  writeFileSync(site.file, '<main>\n  <a href="/old">Go</a>\n</main>\n');
  const one = host(site);

  await one.deliver({ kind: ToHost.Link, at: 'src/Page.svelte:2:3', edit: { href: '/new' }, editId: 'edit-2' } as unknown as HostMessage);

  expect(site.text()).toContain('href="/new"');
});

it('writes an edit once when the page repeats it to a host that never stopped', async () => {
  const site = project();
  const one = host(site);

  await Promise.all([one.deliver(DUPLICATE), one.deliver(DUPLICATE)]);
  await one.deliver(DUPLICATE);

  expect(site.text()).toBe(TWICE);
});
