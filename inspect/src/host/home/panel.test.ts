import { describe, expect, it, vi } from 'vitest';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { Template } from '../../../../cli/lib/scaffold/templates';
import type { Landing } from '../landing-server';
import { homePanelHtml, homeRequests, type PanelDeps } from './panel';

const landingOf = (): Landing => ({ shown: () => true, html: () => '', call: vi.fn(async () => ({ status: 200, body: { ok: true } })) });

const depsOf = (over: Partial<PanelDeps> = {}): PanelDeps => ({ landing: landingOf(), pickFolder: vi.fn(async () => '/code/picked'), ...over });

describe('what the dashboard panel asks of VS Code', () => {
  it('loads the model from the landing', async () => {
    const deps = depsOf();

    await homeRequests(deps)({ id: 1, route: 'model', body: null });

    expect(deps.landing.call).toHaveBeenCalledWith({ method: 'GET', path: '/home/api/model', body: null });
  });

  it('opens a folder through the landing and answers with its outcome', async () => {
    const deps = depsOf();

    const reply = await homeRequests(deps)({ id: 2, route: 'open', body: { dir: '/code/app' } });

    expect(deps.landing.call).toHaveBeenCalledWith({ method: 'POST', path: '/home/api/open', body: { dir: '/code/app' } });
    expect(reply).toEqual({ id: 2, result: { ok: true } });
  });

  it('creates a project through the landing', async () => {
    const deps = depsOf();
    const ask = { parent: '~/Documents', name: 'shop', stack: Stack.ReactVite, template: Template.Blank };

    await homeRequests(deps)({ id: 3, route: 'create', body: ask });

    expect(deps.landing.call).toHaveBeenCalledWith({ method: 'POST', path: '/home/api/create', body: ask });
  });

  it('starts a Figma Sites import and asks for its progress through the landing', async () => {
    const deps = depsOf();
    const ask = { url: 'https://a.figma.site/', parent: '/docs' };

    await homeRequests(deps)({ id: 5, route: 'migrate', body: ask });
    await homeRequests(deps)({ id: 6, route: 'migrate-progress', body: null });

    expect(deps.landing.call).toHaveBeenNthCalledWith(1, { method: 'POST', path: '/home/api/migrate', body: ask });
    expect(deps.landing.call).toHaveBeenNthCalledWith(2, { method: 'POST', path: '/home/api/migrate-progress', body: null });
  });

  it('shows the folder dialog and answers with the chosen folder', async () => {
    const deps = depsOf();

    expect(await homeRequests(deps)({ id: 4, route: 'pick', body: null })).toEqual({ id: 4, result: '/code/picked' });
    expect(deps.pickFolder).toHaveBeenCalled();
  });

  it('answers null when the dialog is cancelled', async () => {
    const deps = depsOf({ pickFolder: vi.fn(async () => null) });

    expect(await homeRequests(deps)({ id: 5, route: 'pick', body: null })).toEqual({ id: 5, result: null });
  });
});

describe('the dashboard panel page', () => {
  const html = homePanelHtml({ script: 'vscode-webview://x/vscode.js', styles: ['vscode-webview://x/tokens.css', 'vscode-webview://x/web.css'], cspSource: 'vscode-webview://x', nonce: 'abc' });

  it('runs only its own script, by nonce', () => {
    expect(html).toContain(`script-src 'nonce-abc'`);
    expect(html).toContain('<script nonce="abc" src="vscode-webview://x/vscode.js"></script>');
  });

  it('links every stylesheet and has the bar and main the view mounts into', () => {
    expect(html).toContain('<link rel="stylesheet" href="vscode-webview://x/tokens.css">');
    expect(html).toContain('<link rel="stylesheet" href="vscode-webview://x/web.css">');
    expect(html).toContain('id="bar"');
    expect(html).toContain('id="main"');
  });
});
