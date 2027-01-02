import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserAlerts, desktopBridge } from './alerts';

afterEach(() => vi.unstubAllGlobals());

describe('a desktop shell that offers no alerts', () => {
  it('leaves the page to raise them instead of breaking the editor', () => {
    vi.stubGlobal('window', { feegaDesktop: { desk: {} } });

    expect(desktopBridge()).toBeUndefined();
    expect(() => browserAlerts(() => undefined, async () => null, desktopBridge())).not.toThrow();
  });

  it('hands alerts to a shell that offers them', () => {
    const shell = { show: vi.fn(), clear: vi.fn(), onOpen: vi.fn() };
    vi.stubGlobal('window', { feegaDesktop: shell });

    expect(desktopBridge()).toBe(shell);
  });
});
