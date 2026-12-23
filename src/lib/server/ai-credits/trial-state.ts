import { MACHINE_HOUR_CREDITS } from '$lib/machine-rates';
import { PRO_TRY_CREDITS } from '$lib/pro-credits';
import { CreditsSwitch, TrialMode } from '$lib/server/cloud/plan';
import { called, type LedgerRpc } from './ledger';

export type TrialState = { creditsLeft: number; endsAt: string | null; paid: boolean };

type TrialRow = { credits_left: number; ends_at: string | null; paid: boolean };

export async function trialStateOf(db: LedgerRpc, orgId: string): Promise<TrialState> {
  const data = await called(db, 'org_trial_state', { _org_id: orgId });
  const row = (Array.isArray(data) ? data[0] : data) as TrialRow | null | undefined;

  return { creditsLeft: Number(row?.credits_left) || 0, endsAt: row?.ends_at ?? null, paid: row?.paid === true };
}

export function trialModeOf(state: TrialState): TrialMode {
  if (state.paid) {
    return TrialMode.Paid;
  }

  return state.creditsLeft > 0 ? TrialMode.On : TrialMode.Off;
}

export async function trialModeFor(db: LedgerRpc, orgId: string, credits: CreditsSwitch): Promise<TrialMode> {
  try {
    return trialModeOf(await trialStateOf(db, orgId));
  } catch (error) {
    if (credits === CreditsSwitch.On) {
      throw error;
    }

    return TrialMode.Off;
  }
}

export type TrialView = { hours: number; hoursLeft: number; active: boolean; endsAt: string | null };

export const trialViewOf = (state: TrialState): TrialView => ({
  hours: PRO_TRY_CREDITS / MACHINE_HOUR_CREDITS,
  hoursLeft: Math.floor(state.creditsLeft / MACHINE_HOUR_CREDITS),
  active: trialModeOf(state) === TrialMode.On,
  endsAt: state.endsAt
});
