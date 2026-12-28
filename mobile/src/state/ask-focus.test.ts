import { describe, expect, it, vi } from 'vitest';
import { askFocus, onAskFocus, takeFocus } from './ask-focus';

describe('askFocus', () => {
  it('tells a field that is on screen', () => {
    const heard = vi.fn();
    const stop = onAskFocus(heard);
    askFocus();
    stop();

    expect(heard).toHaveBeenCalledTimes(1);
    takeFocus();
  });

  it('keeps the request for a field that mounts after it', () => {
    askFocus();

    expect(takeFocus()).toBe(true);
    expect(takeFocus()).toBe(false);
  });

  it('stops telling a field that left', () => {
    const heard = vi.fn();
    onAskFocus(heard)();
    askFocus();
    takeFocus();

    expect(heard).not.toHaveBeenCalled();
  });
});
