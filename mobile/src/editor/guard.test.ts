import { describe, expect, it, vi } from 'vitest';
import { guarded } from './guard';

describe('messages from a hidden editor', () => {
  it('reach the handlers while the editor is shown', () => {
    const onMessage = vi.fn();
    guarded({ onMessage }, true, () => undefined).onMessage?.({} as never);

    expect(onMessage).toHaveBeenCalledOnce();
  });

  it('do nothing while it is hidden, so a late back cannot leave the chat', () => {
    const onMessage = vi.fn();
    guarded({ onMessage }, false, () => undefined).onMessage?.({} as never);

    expect(onMessage).not.toHaveBeenCalled();
  });

  it('free the view instead of reopening when the page process dies while hidden', () => {
    const recover = vi.fn();
    const free = vi.fn();
    guarded({ onContentProcessDidTerminate: recover }, false, free).onContentProcessDidTerminate?.({} as never);

    expect(free).toHaveBeenCalledOnce();
    expect(recover).not.toHaveBeenCalled();
  });
});
