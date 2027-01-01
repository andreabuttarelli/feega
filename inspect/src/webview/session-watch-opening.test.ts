import { describe, expect, it, vi } from 'vitest';
import { AWAY_AFTER_MS, Cut, Probe, SHOW_AFTER_MS, sessionWatch } from './session-watch';

describe('a project that is still opening', () => {
  function watched() {
    vi.useFakeTimers();
    const show = vi.fn();
    let opening = true;
    const watch = sessionWatch({ probe: async () => Probe.HostAway, end: vi.fn(), hurry: vi.fn(), reopen: vi.fn(), mayReopen: () => true, opening: () => opening, show, now: Date.now, after: (run, ms) => void setTimeout(run, ms) });

    return { watch, show, connected: () => (opening = false) };
  }

  it('never covers the editor while there is nothing to lose yet', async () => {
    const { watch, show } = watched();

    watch.closed();
    await vi.advanceTimersByTimeAsync(AWAY_AFTER_MS + 1);
    watch.closed();
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 1);

    expect(show).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('says it when a connected project is lost', async () => {
    const { watch, show, connected } = watched();

    watch.closed();
    connected();
    watch.opened();
    watch.closed();
    await vi.advanceTimersByTimeAsync(SHOW_AFTER_MS + 1);

    expect(show).toHaveBeenLastCalledWith(Cut.Waiting);
    vi.useRealTimers();
  });
});
