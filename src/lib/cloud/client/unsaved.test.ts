import { describe, expect, it, vi } from 'vitest';
import { guardUnload, pendingOf, Pending } from './unsaved';

const original = { 'a.ts': 'one' };

describe('pendingOf', () => {
  it('nothing is pending while the files match the repository', () => {
    expect(pendingOf({ original, now: { ...original }, saved: null })).toBe(Pending.No);
  });

  it('an edit that was never downloaded or opened is pending', () => {
    expect(pendingOf({ original, now: { 'a.ts': 'two' }, saved: null })).toBe(Pending.Yes);
  });

  it('nothing is pending right after a patch or a pull request', () => {
    const now = { 'a.ts': 'two' };

    expect(pendingOf({ original, now, saved: { ...now } })).toBe(Pending.No);
  });

  it('an edit after the patch is pending again', () => {
    expect(pendingOf({ original, now: { 'a.ts': 'three' }, saved: { 'a.ts': 'two' } })).toBe(Pending.Yes);
  });

  it('a new file counts as pending', () => {
    expect(pendingOf({ original, now: { ...original, 'b.ts': 'x' }, saved: null })).toBe(Pending.Yes);
  });
});

describe('guardUnload', () => {
  function target() {
    const listeners: Record<string, (event: Event) => void> = {};
    return {
      addEventListener: (type: string, fn: (event: Event) => void) => (listeners[type] = fn),
      removeEventListener: (type: string) => delete listeners[type],
      fire: () => {
        const event = { preventDefault: vi.fn(), returnValue: undefined as unknown } as unknown as BeforeUnloadEvent;
        listeners.beforeunload?.(event);
        return event;
      }
    };
  }

  it('asks the browser to confirm while changes are pending', () => {
    const win = target();
    guardUnload(win, () => Pending.Yes);

    const event = win.fire();

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.returnValue).toBe('');
  });

  it('lets the tab close when nothing is pending', () => {
    const win = target();
    guardUnload(win, () => Pending.No);

    expect(win.fire().preventDefault).not.toHaveBeenCalled();
  });

  it('stops guarding once released', () => {
    const win = target();
    guardUnload(win, () => Pending.Yes).release();

    expect(win.fire().preventDefault).not.toHaveBeenCalled();
  });
});
