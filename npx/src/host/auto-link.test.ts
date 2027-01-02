import { describe, expect, it, vi } from 'vitest';
import { autoLink, closeLink } from './auto-link';
import { LinkedBy } from './phone-port';

function rig() {
  const state = { user: 'ada' as string | null, on: true, free: true, held: false, linked: null as LinkedBy | null };
  const port = {
    join: vi.fn(async () => ((state.linked = LinkedBy.Itself), true)),
    watch: vi.fn(async () => undefined),
    unlink: vi.fn((only?: LinkedBy) => void ((!only || only === state.linked) && (state.linked = null))),
    close: vi.fn(() => void (state.linked = null)),
    linked: () => state.linked !== null
  };
  const lease = { tryClaim: () => state.free && (state.held = true), claim: () => undefined, holds: () => state.held, renew: () => undefined, release: () => void (state.held = false) };
  const step = autoLink({ port: port as never, lease, account: async () => state.user, enabled: () => state.on, now: () => 0 });

  return { state, port, step };
}

describe('connecting by itself on the computer', () => {
  it('links once signed in, and closes on sign out', async () => {
    const { state, step } = rig();

    await step();
    expect(state.linked).toBe(LinkedBy.Itself);

    state.user = null;
    await step();
    expect(state.linked).toBeNull();
  });

  it('registers nothing while signed out', async () => {
    const { state, port, step } = rig();
    state.user = null;

    await step();

    expect(port.join).not.toHaveBeenCalled();
  });

  it('drops its own link when the switch goes off, and keeps one the person asked for', async () => {
    const { state, step } = rig();
    await step();

    state.on = false;
    await step();
    expect(state.linked).toBeNull();

    state.linked = LinkedBy.Person;
    state.held = true;
    await step();
    expect(state.linked).toBe(LinkedBy.Person);
  });

  it('leaves the link to the process that holds it', async () => {
    const { state, port, step } = rig();
    state.free = false;

    await step();

    expect(port.join).not.toHaveBeenCalled();
    expect(port.watch).toHaveBeenCalled();
  });
});

it('lets go of the link when it closes, so another process can take it at once', () => {
  const log: string[] = [];

  closeLink(() => void log.push('stopped'), { close: () => void log.push('closed') }, { release: () => void log.push('released') });

  expect(log).toEqual(['stopped', 'closed', 'released']);
});
