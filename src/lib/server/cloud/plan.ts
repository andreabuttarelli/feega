import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { OrgRoleName, type OrgRole } from '$lib/org-roles';
import type { Db } from '$lib/server/db/client';
import { subscriptionStore } from '$lib/server/subscription/store';
import { cloudSeatsOf } from '$lib/server/subscription/synced-subscription';
import { allCloudPriceIds } from '$lib/server/cloud-price-env';
import { editorCount } from '$lib/server/team/seat-billing';
import { cloudPlanActive } from '$lib/server/ai-credits/cloud-plan';
import type { Allowance } from '$lib/server/cloud-sandbox/abuse';
import { aiOffered } from '$lib/server/ai-credits/abuse-policy';
import { ADD_ON_PLANS, ENTITLEMENT_OF_PRICE, STORE_PLAN_PRICE, type Entitlement } from '$lib/credit-plans';
import { CREDITS_PER_HOUR, MachineProvider } from '$lib/machine-rates';
import { freeWindowOpen } from './free-window';
import { Visibility } from './sessions';

export enum PlanState {
  SoloFree = 'solo_free',
  FreeTeam = 'free_team',
  TeamUnpaid = 'team_unpaid',
  TeamPaid = 'team_paid',
  CloudPaid = 'cloud_paid',
  Bypass = 'bypass'
}

export enum CloudAction {
  UseCloud = 'use_cloud',
  ShareLink = 'share_link',
  ShareOrg = 'share_org',
  AddEditor = 'add_editor',
  ClientPreview = 'client_preview',
  CarryGithubRef = 'carry_github_ref',
  CarryPrivateCopy = 'carry_private_copy'
}

export enum Who {
  Everyone = 'everyone',
  Owner = 'owner',
  Nobody = 'nobody'
}

export enum PlanRefusal {
  SeatsRequired = 'seats_required',
  TeamRequired = 'team_required',
  CloudRequired = 'cloud_required'
}

export type Plan = { state: PlanState; editors: number; seats: number };

const { Everyone, Owner, Nobody } = Who;

export const PLAN_RULES: Record<PlanState, Record<CloudAction, Who>> = {
  [PlanState.SoloFree]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Nobody, [CloudAction.ShareOrg]: Nobody, [CloudAction.AddEditor]: Nobody, [CloudAction.ClientPreview]: Nobody, [CloudAction.CarryGithubRef]: Everyone, [CloudAction.CarryPrivateCopy]: Nobody },
  [PlanState.FreeTeam]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Everyone, [CloudAction.ShareOrg]: Everyone, [CloudAction.AddEditor]: Owner, [CloudAction.ClientPreview]: Everyone, [CloudAction.CarryGithubRef]: Everyone, [CloudAction.CarryPrivateCopy]: Nobody },
  [PlanState.TeamUnpaid]: { [CloudAction.UseCloud]: Owner, [CloudAction.ShareLink]: Nobody, [CloudAction.ShareOrg]: Nobody, [CloudAction.AddEditor]: Nobody, [CloudAction.ClientPreview]: Nobody, [CloudAction.CarryGithubRef]: Everyone, [CloudAction.CarryPrivateCopy]: Nobody },
  [PlanState.TeamPaid]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Everyone, [CloudAction.ShareOrg]: Everyone, [CloudAction.AddEditor]: Owner, [CloudAction.ClientPreview]: Everyone, [CloudAction.CarryGithubRef]: Everyone, [CloudAction.CarryPrivateCopy]: Everyone },
  [PlanState.CloudPaid]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Everyone, [CloudAction.ShareOrg]: Everyone, [CloudAction.AddEditor]: Everyone, [CloudAction.ClientPreview]: Everyone, [CloudAction.CarryGithubRef]: Everyone, [CloudAction.CarryPrivateCopy]: Everyone },
  [PlanState.Bypass]: { [CloudAction.UseCloud]: Everyone, [CloudAction.ShareLink]: Everyone, [CloudAction.ShareOrg]: Everyone, [CloudAction.AddEditor]: Everyone, [CloudAction.ClientPreview]: Everyone, [CloudAction.CarryGithubRef]: Everyone, [CloudAction.CarryPrivateCopy]: Everyone }
};

const FEWEST_PEOPLE = ENTITLEMENT_OF_PRICE[20].people;
const MOST_PEOPLE = ENTITLEMENT_OF_PRICE[100].people;

export const PEOPLE_WITHOUT_TIER: Record<PlanState, number> = {
  [PlanState.SoloFree]: FEWEST_PEOPLE,
  [PlanState.FreeTeam]: FEWEST_PEOPLE,
  [PlanState.TeamUnpaid]: FEWEST_PEOPLE,
  [PlanState.CloudPaid]: FEWEST_PEOPLE,
  [PlanState.TeamPaid]: MOST_PEOPLE,
  [PlanState.Bypass]: MOST_PEOPLE
};

const FREE_SANDBOX: Allowance = { concurrentPerUser: 1, concurrentPerOrg: 2, dailyHoursPerUser: 4, skipsAccountAge: false, onCloudPlan: false, peopleAtOnce: FEWEST_PEOPLE };
const OUT_OF_CREDITS_SANDBOX: Allowance = { ...FREE_SANDBOX, outOfCredits: true };
export const PAID_SANDBOX: Allowance = { concurrentPerUser: 2, concurrentPerOrg: 5, dailyHoursPerUser: 12, skipsAccountAge: true, onCloudPlan: true, peopleAtOnce: FEWEST_PEOPLE };

export const SANDBOX_ALLOWANCE: Record<PlanState, Allowance> = {
  [PlanState.SoloFree]: FREE_SANDBOX,
  [PlanState.FreeTeam]: FREE_SANDBOX,
  [PlanState.TeamUnpaid]: FREE_SANDBOX,
  [PlanState.TeamPaid]: { ...PAID_SANDBOX, peopleAtOnce: PEOPLE_WITHOUT_TIER[PlanState.TeamPaid] },
  [PlanState.CloudPaid]: PAID_SANDBOX,
  [PlanState.Bypass]: { concurrentPerUser: 5, concurrentPerOrg: 20, dailyHoursPerUser: 24, skipsAccountAge: true, onCloudPlan: true, peopleAtOnce: PEOPLE_WITHOUT_TIER[PlanState.Bypass] }
};

export enum TrialMode {
  On = 'on',
  Paid = 'paid',
  Off = 'off'
}

const TRIAL_SANDBOX: Allowance = { concurrentPerUser: 1, concurrentPerOrg: 1, dailyHoursPerUser: 8, skipsAccountAge: false, onCloudPlan: true };

const OF_PAID_PLAN: ReadonlySet<PlanState> = new Set([PlanState.TeamPaid, PlanState.Bypass]);

const ALLOWANCE_OF_TRIAL: Partial<Record<TrialMode, Allowance>> = { [TrialMode.On]: TRIAL_SANDBOX, [TrialMode.Paid]: PAID_SANDBOX };

export enum CreditsSwitch {
  On = 'on',
  Off = 'off'
}

export const creditsSwitchOf = (variables: Record<string, string | undefined>): CreditsSwitch => (aiOffered(variables) ? CreditsSwitch.On : CreditsSwitch.Off);

function baseAllowanceOf(state: PlanState, trial: TrialMode, credits: CreditsSwitch): Allowance {
  if (credits === CreditsSwitch.On && trial === TrialMode.Off && state !== PlanState.Bypass) {
    return state === PlanState.TeamPaid ? OUT_OF_CREDITS_SANDBOX : FREE_SANDBOX;
  }
  if (OF_PAID_PLAN.has(state)) {
    return SANDBOX_ALLOWANCE[state];
  }

  return ALLOWANCE_OF_TRIAL[trial] ?? SANDBOX_ALLOWANCE[state];
}

const tierAllowance = ({ hoursPerDay, machines, people, size }: Entitlement): Allowance => ({
  ...PAID_SANDBOX,
  dailyHoursPerUser: hoursPerDay,
  concurrentPerUser: machines,
  concurrentPerOrg: Math.max(PAID_SANDBOX.concurrentPerOrg, machines),
  peopleAtOnce: people,
  size
});

const higher = (a: Allowance, b: Allowance): Allowance => ({
  ...a,
  dailyHoursPerUser: Math.max(a.dailyHoursPerUser, b.dailyHoursPerUser),
  concurrentPerUser: Math.max(a.concurrentPerUser, b.concurrentPerUser),
  concurrentPerOrg: Math.max(a.concurrentPerOrg, b.concurrentPerOrg),
  peopleAtOnce: Math.max(a.peopleAtOnce ?? FEWEST_PEOPLE, b.peopleAtOnce ?? FEWEST_PEOPLE),
  size: b.size
});

export type TierStep = { allowance: Allowance; priceEur: number; credits: number; creditHours: number; storeProduct: string | null };

const storeProductOf = (price: number): string | null => Object.entries(STORE_PLAN_PRICE).find(([, one]) => one === price)?.[0] ?? null;

export const TIER_LADDER: readonly TierStep[] = ADD_ON_PLANS.map((plan) => ({
  allowance: tierAllowance(plan.entitlement),
  priceEur: plan.price,
  credits: plan.credits,
  creditHours: Math.floor(plan.credits / CREDITS_PER_HOUR[MachineProvider.Agent37][plan.entitlement.size]),
  storeProduct: storeProductOf(plan.price)
})).sort((a, b) => a.allowance.dailyHoursPerUser - b.allowance.dailyHoursPerUser);

export function allowanceOf(state: PlanState, trial: TrialMode, credits: CreditsSwitch = CreditsSwitch.Off, tier: Entitlement | null = null): Allowance {
  const base = baseAllowanceOf(state, trial, credits);

  return tier && base.onCloudPlan && !base.outOfCredits ? higher(base, tierAllowance(tier)) : base;
}

const REFUSAL_OF: Record<CloudAction, PlanRefusal> = {
  [CloudAction.UseCloud]: PlanRefusal.SeatsRequired,
  [CloudAction.ShareLink]: PlanRefusal.SeatsRequired,
  [CloudAction.ShareOrg]: PlanRefusal.TeamRequired,
  [CloudAction.AddEditor]: PlanRefusal.SeatsRequired,
  [CloudAction.ClientPreview]: PlanRefusal.CloudRequired,
  [CloudAction.CarryGithubRef]: PlanRefusal.CloudRequired,
  [CloudAction.CarryPrivateCopy]: PlanRefusal.CloudRequired
};

export const SHARE_ACTION: Record<Visibility, CloudAction> = {
  [Visibility.Link]: CloudAction.ShareLink,
  [Visibility.Org]: CloudAction.ShareOrg,
  [Visibility.Own]: CloudAction.UseCloud
};

const SEPARATOR = ',';
const NO_SEATS = 0;
const FREE_EDITORS = 1;

const SEATS_OF: Record<PlanState, (seats: number) => number> = {
  [PlanState.SoloFree]: () => NO_SEATS,
  [PlanState.FreeTeam]: () => Infinity,
  [PlanState.TeamUnpaid]: () => NO_SEATS,
  [PlanState.TeamPaid]: (seats) => seats,
  [PlanState.CloudPaid]: () => Infinity,
  [PlanState.Bypass]: () => Infinity
};

export function cloudOrgIds(): ReadonlySet<string> {
  const listed = (env.CLOUD_ORG_IDS ?? '').split(SEPARATOR).map((id) => id.trim());

  return new Set(listed.filter(Boolean));
}

export const isBypassOrg = (orgId: string): boolean => cloudOrgIds().has(orgId);

export async function cloudSeats(db: SupabaseClient, orgId: string): Promise<number> {
  if (isBypassOrg(orgId)) {
    return Infinity;
  }

  const priceIds = allCloudPriceIds();
  if (!priceIds.length) {
    return NO_SEATS;
  }

  const row = await subscriptionStore(db as unknown as Db).ofOrg(orgId);

  return cloudSeatsOf(row, priceIds, Date.now());
}

export function planStateOf(input: { bypass: boolean; editors: number; seats: number; cloudPlan: boolean; nowMs: number }): PlanState {
  if (input.bypass) {
    return PlanState.Bypass;
  }
  if (input.seats > NO_SEATS) {
    return PlanState.TeamPaid;
  }
  if (input.cloudPlan) {
    return PlanState.CloudPaid;
  }

  if (freeWindowOpen(input.nowMs)) {
    return PlanState.FreeTeam;
  }

  return input.editors > FREE_EDITORS ? PlanState.TeamUnpaid : PlanState.SoloFree;
}

export async function planOf(db: SupabaseClient, orgId: string, nowMs: number = Date.now()): Promise<Plan> {
  const editors = await editorCount(db as unknown as Db, orgId);
  const seats = await cloudSeats(db, orgId);
  const cloudPlan = seats === NO_SEATS && (await cloudPlanActive(db as unknown as Db, orgId, nowMs));
  const state = planStateOf({ bypass: isBypassOrg(orgId), editors, seats, cloudPlan, nowMs });

  return { state, editors, seats: Number.isFinite(seats) ? seats : NO_SEATS };
}

export function allows(plan: Plan, action: CloudAction, role: OrgRole): boolean {
  const who = PLAN_RULES[plan.state][action];

  return who === Everyone || (who === Owner && role === OrgRoleName.Owner);
}

export function refusalFor(plan: Plan, action: CloudAction, role: OrgRole): PlanRefusal | null {
  return allows(plan, action, role) ? null : REFUSAL_OF[action];
}

export const paidSeats = (plan: Plan): number => SEATS_OF[plan.state](plan.seats);
