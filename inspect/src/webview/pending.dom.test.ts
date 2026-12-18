import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPINNER_DELAY_MS, pending, setPendingErrorSink } from './pending';

type Settle = { resolve: () => void; reject: (reason: unknown) => void };

let button: HTMLButtonElement;
let errors: string[];
let calls: number;
let settle: Settle;
let action: ReturnType<typeof pending>;

const slow = () => {
  calls++;
  return new Promise<void>((resolve, reject) => (settle = { resolve, reject }));
};

const flush = () => vi.advanceTimersByTimeAsync(0);

const mountWith = (handler: (event: Event) => unknown) => {
  button = document.createElement('button');
  document.body.append(button);
  action = pending(button, handler);
};

beforeEach(() => {
  vi.useFakeTimers();
  errors = [];
  calls = 0;
  setPendingErrorSink((text) => void errors.push(text));
});

afterEach(() => {
  action?.destroy?.();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('a pending button', () => {
  it('blocks a second click while the first is pending', () => {
    mountWith(slow);

    button.click();
    button.click();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(calls).toBe(1);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-busy')).toBe('true');
  });

  it('shows the spinner only after the delay', async () => {
    mountWith(slow);
    button.click();

    await vi.advanceTimersByTimeAsync(SPINNER_DELAY_MS - 1);
    expect(button.hasAttribute('data-spinning')).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(button.hasAttribute('data-spinning')).toBe(true);
  });

  it('never shows the spinner for a fast action', async () => {
    mountWith(slow);
    button.click();
    settle.resolve();
    await flush();
    await vi.advanceTimersByTimeAsync(SPINNER_DELAY_MS * 2);

    expect(button.hasAttribute('data-spinning')).toBe(false);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.hasAttribute('aria-busy')).toBe(false);
  });

  it('returns to normal when the promise settles and accepts a new click', async () => {
    mountWith(slow);
    button.click();
    await vi.advanceTimersByTimeAsync(SPINNER_DELAY_MS);
    settle.resolve();
    await flush();

    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.hasAttribute('aria-busy')).toBe(false);
    expect(button.hasAttribute('data-spinning')).toBe(false);

    button.click();
    expect(calls).toBe(2);
  });

  it('recovers on reject and shows the error through the notice sink', async () => {
    mountWith(slow);
    button.click();
    settle.reject(new Error('push refused'));
    await flush();

    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.hasAttribute('aria-busy')).toBe(false);
    expect(errors).toEqual(['push refused']);
  });

  it('ignores a handler that returns nothing', () => {
    let fired = 0;
    mountWith(() => void fired++);
    button.click();
    button.click();

    expect(fired).toBe(2);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
  });

  it('uses the newest handler after an update', () => {
    mountWith(slow);
    const next = vi.fn();
    action.update?.(next);
    button.click();

    expect(next).toHaveBeenCalledOnce();
    expect(calls).toBe(0);
  });

  it('guards a switch on change and makes it inert while pending', async () => {
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    document.body.append(toggle);
    const guard = pending(toggle, slow);

    toggle.dispatchEvent(new Event('change', { bubbles: true }));
    toggle.dispatchEvent(new Event('change', { bubbles: true }));
    expect(calls).toBe(1);
    expect(toggle.inert).toBe(true);

    settle.resolve();
    await flush();
    expect(toggle.inert).toBe(false);
    guard.destroy();
  });
});
