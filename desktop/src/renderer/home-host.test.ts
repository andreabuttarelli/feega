import { describe, expect, it, vi } from 'vitest';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';
import { barInset, desktopHost, type HomeBridge } from './home-host';

const bridgeOf = (): HomeBridge => ({
  openDir: vi.fn(async () => undefined),
  pickFolder: vi.fn(async () => undefined),
  pickParent: vi.fn(async () => '/picked'),
  createProject: vi.fn(async () => undefined),
  openInBrowser: vi.fn(async () => undefined),
  cloneProject: vi.fn(async () => undefined),
  migrateSite: vi.fn(async () => undefined)
});

describe('the desktop home host is the electron bridge', () => {
  it('opens a project with the bridge openDir', async () => {
    const bridge = bridgeOf();

    await desktopHost(bridge, 'darwin').open('/code/app');

    expect(bridge.openDir).toHaveBeenCalledWith('/code/app');
  });

  it('picks folders with the native dialogs', async () => {
    const bridge = bridgeOf();
    const host = desktopHost(bridge, 'darwin');

    await host.pickFolder();

    expect(bridge.pickFolder).toHaveBeenCalled();
    expect(await host.pickParent()).toBe('/picked');
  });

  it('creates, opens in the browser and clones through the bridge', async () => {
    const bridge = bridgeOf();
    const host = desktopHost(bridge, 'darwin');
    const ask = { parent: '/docs', name: 'site', stack: Stack.Next, template: Template.Landing };

    await host.create(ask);
    await host.openInBrowser('p1');
    await host.clone('p1');

    expect(bridge.createProject).toHaveBeenCalledWith(ask);
    expect(bridge.openInBrowser).toHaveBeenCalledWith('p1');
    expect(bridge.cloneProject).toHaveBeenCalledWith('p1');
  });

  it('migrates a Figma Sites site through the bridge', async () => {
    const bridge = bridgeOf();
    const ask = { url: 'https://a.figma.site/', parent: '/docs' };

    await desktopHost(bridge, 'darwin').migrate(ask);

    expect(bridge.migrateSite).toHaveBeenCalledWith(ask);
  });

  it.each([
    ['darwin', 80],
    ['win32', 14],
    ['linux', 14]
  ])('leaves room for the title bar buttons only on macOS (%s: %ipx)', (platform, inset) => {
    expect(desktopHost(bridgeOf(), platform).titlebarInset).toBe(inset);
  });
});

describe('the bar inset', () => {
  const host = (platform: string) => desktopHost(bridgeOf(), platform);

  it('keeps room for the window buttons on a mac window', () => {
    expect(barInset(host('darwin'), false)).toBe(80);
  });

  it('gives the room back in full screen, where the buttons are gone', () => {
    expect(barInset(host('darwin'), true)).toBe(14);
  });

  it('is the same gutter on windows and linux in either state', () => {
    expect(barInset(host('win32'), true)).toBe(14);
    expect(barInset(host('linux'), false)).toBe(14);
  });
});
