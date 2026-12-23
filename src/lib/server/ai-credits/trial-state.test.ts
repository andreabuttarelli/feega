import { describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({ env: {} }));
vi.mock('$lib/server/subscription/store', () => ({ subscriptionStore: () => ({ ofOrg: async () => null }) }));

import { MACHINE_HOUR_CREDITS } from '$lib/machine-rates';
import { CreditsSwitch, TrialMode } from '$lib/server/cloud/plan';
import { PRO_TRY_CREDITS as TRIAL_CREDITS } from '$lib/pro-credits';
import { trialModeFor, trialModeOf, trialStateOf, trialViewOf } from './trial-state';

const rpcReturning = (row: unknown) => ({ rpc: async () => ({ data: row, error: null }) });

const failingRpc = { rpc: async () => ({ data: null, error: { message: 'function org_trial_state does not exist' } }) };

describe('the trial of a team', () => {
  it('is no trial, not a crash, when credits are off and the trial cannot be read', async () => {
    expect(await trialModeFor(failingRpc, 'org-1', CreditsSwitch.Off)).toBe(TrialMode.Off);
  });

  it('still fails when credits are on and the trial cannot be read', async () => {
    await expect(trialModeFor(failingRpc, 'org-1', CreditsSwitch.On)).rejects.toThrow('org_trial_state');
  });

  it('reads what the database says about it', async () => {
    const db = rpcReturning([{ credits_left: 120, ends_at: '2027-01-01T00:00:00Z', paid: false }]);

    expect(await trialStateOf(db, 'org-1')).toEqual({ creditsLeft: 120, endsAt: '2027-01-01T00:00:00Z', paid: false });
  });

  it('is empty when there is no trial', async () => {
    expect(await trialStateOf(rpcReturning([]), 'org-1')).toEqual({ creditsLeft: 0, endsAt: null, paid: false });
  });

  it('is a trial only while credits are left and nothing was bought', () => {
    expect(trialModeOf({ creditsLeft: 10, endsAt: null, paid: false })).toBe(TrialMode.On);
    expect(trialModeOf({ creditsLeft: 10, endsAt: null, paid: true })).toBe(TrialMode.Paid);
    expect(trialModeOf({ creditsLeft: 0, endsAt: null, paid: false })).toBe(TrialMode.Off);
  });

  it('shows hours of cloud machine computed from the constants, never credits', () => {
    const view = trialViewOf({ creditsLeft: TRIAL_CREDITS - MACHINE_HOUR_CREDITS * 3, endsAt: '2027-01-01T00:00:00Z', paid: false });

    expect(view).toEqual({ hours: TRIAL_CREDITS / MACHINE_HOUR_CREDITS, hoursLeft: TRIAL_CREDITS / MACHINE_HOUR_CREDITS - 3, active: true, endsAt: '2027-01-01T00:00:00Z' });
  });

  it('keeps the offer visible before the trial starts', () => {
    expect(trialViewOf({ creditsLeft: 0, endsAt: null, paid: false })).toMatchObject({ hours: 5, hoursLeft: 0, active: false });
  });
});
