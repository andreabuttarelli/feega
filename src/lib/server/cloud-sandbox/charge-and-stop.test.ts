import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '$lib/machine-rates';
import { CREDITS_GRACE_MS, chargeAndStop } from './charge-and-stop';
import type { Charging } from './machine-billing';
import { StopCause, StopResult, type Deps } from './service';
import type { SandboxRow } from './ledger-db';

const NOW = 10_000_000_000;

const row = (over: Partial<SandboxRow> = {}) => ({ id: 's1', orgId: 'o1', creditsOutAtMs: null, ...over }) as SandboxRow;

const empty: Charging = { running: async () => [{ id: 's1', orgId: 'o1', provider: 'vercel' as never, startedAtMs: NOW - MINUTE_MS, chargedMinutes: 0 }], markCharged: async () => undefined, reserve: async () => false, settle: async () => undefined, note: () => undefined };

function world(rows: SandboxRow[], stop: () => Promise<StopResult>) {
  const patches: { id: string; patch: unknown }[] = [];
  const stopped: string[] = [];
  const deps = { nowMs: () => NOW, store: { live: async () => rows, patch: async (id: string, _within: unknown, patch: unknown) => void patches.push({ id, patch }) } } as unknown as Deps;
  const doStop = async (_deps: Deps, target: SandboxRow) => {
    stopped.push(target.id);

    return stop();
  };

  return { deps, patches, stopped, doStop };
}

describe('charging the machines in the cron', () => {
  it('does nothing and reports nothing when charging is off', async () => {
    expect(await chargeAndStop({} as never, null)).toBeNull();
  });

  it('starts a grace period instead of stopping the first time the credits run out', async () => {
    const w = world([row()], async () => StopResult.Stopped);

    await chargeAndStop(w.deps, empty, w.doStop);

    expect(w.stopped).toEqual([]);
    expect(w.patches).toEqual([{ id: 's1', patch: { creditsOutAtMs: NOW } }]);
  });

  it('stops the machine once the grace period is over', async () => {
    const w = world([row({ creditsOutAtMs: NOW - CREDITS_GRACE_MS - 1 })], async () => StopResult.Stopped);

    await chargeAndStop(w.deps, empty, w.doStop);

    expect(w.stopped).toEqual(['s1']);
  });

  it('stops a machine with unsaved work only after the work is saved out, and says where', async () => {
    const w = world([row({ creditsOutAtMs: NOW - CREDITS_GRACE_MS - 1 })], async () => StopResult.Stopped);
    const asked: StopCause[] = [];
    const stop = async (deps: Deps, target: SandboxRow, cause: StopCause) => {
      asked.push(cause);

      return cause === StopCause.Credits ? StopResult.Unsaved : w.doStop(deps, target);
    };

    const out = await chargeAndStop(w.deps, empty, stop, async () => ({ saved: true, where: 'feega/work-s1' }));

    expect(asked).toEqual([StopCause.Credits, StopCause.Confirmed]);
    expect(out?.savedTo).toEqual({ s1: 'feega/work-s1' });
    expect(out?.kept).toEqual([]);
  });

  it('keeps a machine running when the work could not be saved out, and says why', async () => {
    const w = world([row({ creditsOutAtMs: NOW - CREDITS_GRACE_MS - 1 })], async () => StopResult.Unsaved);

    const out = await chargeAndStop(w.deps, empty, w.doStop, async () => ({ saved: false, why: 'repository not connected' }));

    expect(out?.kept).toEqual(['s1']);
    expect(out?.notSaved).toEqual({ s1: 'repository not connected' });
  });

  it('keeps a machine with unsaved work running after the grace period', async () => {
    const w = world([row({ creditsOutAtMs: NOW - CREDITS_GRACE_MS - 1 })], async () => StopResult.Unsaved);

    const out = await chargeAndStop(w.deps, empty, w.doStop);

    expect(out?.kept).toEqual(['s1']);
  });
});
