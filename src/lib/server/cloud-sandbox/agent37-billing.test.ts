import { describe, expect, it } from 'vitest';
import { Agent37Region, agent37Provider, type Http } from './agent37-provider';

const MINUTE_MS = 60_000;
const NAME = 'fs-a';
const ID = 'rh128nmeq9';

type Recorded = { status: string; events: { type: string; at: number }[]; nowS: number; slept_at?: number; created?: number };

function provider({ status, events, nowS, slept_at, created = events[0]?.at ?? nowS }: Recorded) {
  const box = { id: ID, status, status_reason: null, name: NAME, metadata: {}, created, resources: { cpu: 2, memory: 4, disk: 10 }, ...(slept_at !== undefined && { slept_at }) };
  const http: Http = async (url) => {
    const path = new URL(url).pathname;
    const body = path.endsWith('/events') ? { events } : path === '/v1/instances' ? { data: [box] } : box;

    return { status: 200, json: async () => body };
  };

  return agent37Provider({ http, key: 'sk_live_test', region: Agent37Region.Eu, nowMs: () => nowS * 1000 });
}

const sessionOf = async (recorded: Recorded) => (await provider(recorded).sessions(NAME))[0];

describe('Agent37 sessions follow what Agent37 bills, from recorded shapes', () => {
  it('a stop right after the start is one billed minute, dated after the stop request', async () => {
    const recorded = { status: 'stopped', nowS: 1798032830, events: [{ type: 'instance.started', at: 1798032803 }, { type: 'instance.stopped', at: 1798032863 }] };

    expect(await sessionOf(recorded)).toMatchObject({ startedAtMs: 1798032803_000, stoppedAtMs: 1798032863_000, durationMs: MINUTE_MS });
  });

  it('a stop and a start inside one billed minute leave the session open', async () => {
    const recorded = { status: 'running', nowS: 1798032983, events: [{ type: 'instance.started', at: 1798032803 }, { type: 'instance.stopped', at: 1798032863 }, { type: 'instance.started', at: 1798032923 }] };

    expect(await sessionOf(recorded)).toMatchObject({ stoppedAtMs: null, durationMs: null });
  });

  it('a sleep undone by a wake before its billed minute ended leaves the session open', async () => {
    const recorded = { status: 'running', nowS: 1798033014, events: [{ type: 'instance.started', at: 1798032923 }] };

    expect(await sessionOf(recorded)).toMatchObject({ stoppedAtMs: null, durationMs: null });
  });

  it('a stopped machine with no stop event is closed at the billed minute after we first see it, never left open', async () => {
    const recorded = { status: 'stopped', nowS: 1000 + 150, events: [{ type: 'instance.started', at: 1000 }] };

    expect(await sessionOf(recorded)).toMatchObject({ stoppedAtMs: (1000 + 3 * 60) * 1000, durationMs: 3 * MINUTE_MS });
  });

  it('a sleeping machine with no sleep event is closed where its own slept_at falls, rounded up to the billed minute', async () => {
    const recorded = { status: 'sleeping', nowS: 1000 + 900, slept_at: 1000 + 70, events: [{ type: 'instance.started', at: 1000 }] };

    expect(await sessionOf(recorded)).toMatchObject({ stoppedAtMs: (1000 + 2 * 60) * 1000, durationMs: 2 * MINUTE_MS });
  });

  it('a stopped machine that never reported a start is billed one minute from its creation', async () => {
    const recorded = { status: 'stopped', nowS: 5000, created: 4990, events: [] };

    expect(await sessionOf(recorded)).toMatchObject({ startedAtMs: 4990_000, stoppedAtMs: (4990 + 60) * 1000, durationMs: MINUTE_MS });
  });

  it('adds the closed interval and the one closed by the missing stop event', async () => {
    const recorded = { status: 'stopped', nowS: 3000 + 30, events: [{ type: 'instance.started', at: 1000 }, { type: 'instance.stopped', at: 1060 }, { type: 'instance.started', at: 3000 }] };

    expect(await sessionOf(recorded)).toMatchObject({ stoppedAtMs: (3000 + 60) * 1000, durationMs: 2 * MINUTE_MS });
  });

  it('a machine that is starting is not closed', async () => {
    const recorded = { status: 'starting', nowS: 1200, events: [{ type: 'instance.started', at: 1000 }] };

    expect(await sessionOf(recorded)).toMatchObject({ stoppedAtMs: null, durationMs: null });
  });
});
