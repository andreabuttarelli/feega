import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { afterReload } from './after-reload';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('measures the selection again once the page shows the changed file, even when it is slow', () => {
  let shown = '67px';
  let measured = shown;
  setTimeout(() => (shown = '45px'), 3000);

  afterReload(() => (measured = shown));
  vi.runAllTimers();

  expect(measured).toBe('45px');
});

it('stops when another change takes over', () => {
  const measure = vi.fn();

  afterReload(measure)();
  vi.runAllTimers();

  expect(measure).not.toHaveBeenCalled();
});
