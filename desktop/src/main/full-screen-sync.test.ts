import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { syncFullScreen } from './full-screen-sync';

const windowOf = () => Object.assign(new EventEmitter(), { fullScreen: false, isFullScreen() { return this.fullScreen; } });

describe('the shell learns when the window changes full screen', () => {
  it('publishes when the window enters full screen', () => {
    const window = windowOf();
    const publish = vi.fn();
    syncFullScreen(window, publish);

    window.emit('enter-full-screen');

    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('publishes when the window leaves full screen', () => {
    const window = windowOf();
    const publish = vi.fn();
    syncFullScreen(window, publish);

    window.emit('leave-full-screen');

    expect(publish).toHaveBeenCalledTimes(1);
  });

  it('reads the state from the window, so a reload or a window born in full screen gets it', () => {
    const window = windowOf();
    const sync = syncFullScreen(window, vi.fn());

    window.fullScreen = true;

    expect(sync.on()).toBe(true);
  });

  it('does not publish on a zoom, which is not full screen', () => {
    const window = windowOf();
    const publish = vi.fn();
    syncFullScreen(window, publish);

    window.emit('maximize');

    expect(publish).not.toHaveBeenCalled();
  });
});
