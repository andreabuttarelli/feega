import { describe, expect, it } from 'vitest';
import { Start, startOf } from './home-start';

const reach = { connected: true, online: true, ready: true, agent: true };

describe('startOf', () => {
  it('starts the chat when an agent is reachable', () => {
    expect(startOf(reach)).toBe(Start.Go);
  });

  it('asks where to run when no computer is connected', () => {
    expect(startOf({ ...reach, connected: false })).toBe(Start.Ask);
  });

  it('holds the message on the phone while the computer is off', () => {
    expect(startOf({ ...reach, online: false })).toBe(Start.Hold);
  });

  it('asks where to run when no agent is installed', () => {
    expect(startOf({ ...reach, agent: false })).toBe(Start.Ask);
  });

  it('waits while the agents are still loading', () => {
    expect(startOf({ ...reach, ready: false, agent: false })).toBe(Start.Wait);
  });
});
