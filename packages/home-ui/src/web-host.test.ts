import { describe, expect, it, vi } from 'vitest';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';
import { MigrateState } from './host';
import { webHost, type WebHostDeps } from './web-host';

const depsOf = (reply: unknown): WebHostDeps => ({ post: vi.fn(async () => reply), busy: vi.fn(), done: vi.fn(), failed: vi.fn(), reload: vi.fn(), progress: vi.fn(), wait: vi.fn(async () => undefined) });

describe('the browser home host', () => {
  it('posts the folder to open, shows it busy, then reloads into the editor', async () => {
    const deps = depsOf({ ok: true });

    await webHost(deps).open('/code/app-a');

    expect(deps.post).toHaveBeenCalledWith('open', { dir: '/code/app-a' });
    expect(deps.busy).toHaveBeenCalledWith('app-a');
    expect(deps.reload).toHaveBeenCalled();
  });

  it('shows why a folder could not be opened instead of reloading', async () => {
    const deps = depsOf({ ok: false, reason: 'No web app in that folder.' });

    await webHost(deps).open('/nowhere');

    expect(deps.failed).toHaveBeenCalledWith('nowhere', 'No web app in that folder.');
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('posts a new project and reloads into its editor', async () => {
    const deps = depsOf({ ok: true });
    const ask = { parent: '/docs', name: 'my-site', stack: Stack.ReactVite, template: Template.Landing };

    await webHost(deps).create(ask);

    expect(deps.post).toHaveBeenCalledWith('create', ask);
    expect(deps.busy).toHaveBeenCalledWith('my-site');
    expect(deps.reload).toHaveBeenCalled();
  });

  it('has no native folder dialog and no account projects', async () => {
    const host = webHost(depsOf({ ok: true }));

    expect(await host.pickParent()).toBeNull();
  });

  it('keeps the normal page gutter, there are no window buttons in a page', () => {
    expect(webHost(depsOf({ ok: true })).titlebarInset).toBe(14);
  });

  it('opens the folder the host picked with a native dialog', async () => {
    const deps = { ...depsOf({ ok: true }), pick: vi.fn(async () => '/code/chosen') };

    await webHost(deps).pickFolder();

    expect(deps.pick).toHaveBeenCalled();
    expect(deps.post).toHaveBeenCalledWith('open', { dir: '/code/chosen' });
  });

  it('opens nothing when the dialog is cancelled', async () => {
    const deps = { ...depsOf({ ok: true }), pick: vi.fn(async () => null) };

    await webHost(deps).pickFolder();

    expect(deps.post).not.toHaveBeenCalled();
  });
});

describe('migrating from Figma Sites in the browser home', () => {
  const ask = { url: 'https://simon.figma.site/', parent: '/docs' };
  const running = (lines: string[]) => ({ state: MigrateState.Running, lines, reason: '' });

  it('starts the import, shows each step as it comes, then hands the finished lines over', async () => {
    const replies: unknown[] = [{ ok: true }, running(['reading']), running(['reading', 'downloading']), { state: MigrateState.Done, lines: ['done'], reason: '' }];
    const deps = { ...depsOf(null), post: vi.fn(async () => replies.shift()) };

    await webHost(deps).migrate(ask);

    expect(deps.post).toHaveBeenNthCalledWith(1, 'migrate', ask);
    expect(deps.busy).toHaveBeenCalledWith('simon');
    expect(deps.progress).toHaveBeenCalledWith(['reading', 'downloading']);
    expect(deps.done).toHaveBeenCalledWith(['done']);
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('shows why an import failed instead of reloading', async () => {
    const replies: unknown[] = [{ ok: true }, { state: MigrateState.Failed, lines: [], reason: 'does not match the original' }];
    const deps = { ...depsOf(null), post: vi.fn(async () => replies.shift()) };

    await webHost(deps).migrate(ask);

    expect(deps.failed).toHaveBeenCalledWith('simon', 'does not match the original');
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('shows why an import could not start', async () => {
    const deps = depsOf({ ok: false, reason: 'already running' });

    await webHost(deps).migrate(ask);

    expect(deps.failed).toHaveBeenCalledWith('simon', 'already running');
  });
});
