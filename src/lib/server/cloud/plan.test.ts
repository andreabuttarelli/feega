import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  seatCount: vi.fn(async () => 0)
}));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
vi.mock('$lib/server/subscription/store', async () => {
  const { syncedRow } = await import('$lib/server/subscription/testing/synced-row');

  const rowOf = async () => {
    const seats = await mocks.seatCount();

    return seats ? syncedRow({ item_quantity: seats }) : null;
  };

  return { subscriptionStore: () => ({ ofOrg: rowOf }) };
});

import { fakeDb } from './testing/fake-db';
import { DEFAULT_FREE_CLOUD_UNTIL } from './free-window';
import { allows, CloudAction, PLAN_RULES, planOf, PlanRefusal, PlanState, planStateOf, refusalFor, paidSeats, cloudSeats, Who } from './plan';


const ORG = 'org-1';
const IN_WINDOW = Date.parse('2026-12-11T12:00:00Z');
const AFTER_WINDOW = Date.parse(`${DEFAULT_FREE_CLOUD_UNTIL}T12:00:00Z`);

const billedDb = () => fakeDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }] });

beforeEach(() => {
  for (const key of Object.keys(mocks.env)) {
    delete mocks.env[key];
  }
  mocks.env.STRIPE_PRICE_CLOUD_MONTHLY = 'price_m';
  mocks.env.STRIPE_PRICE_CLOUD_ANNUAL = 'price_a';
  mocks.seatCount.mockReset();
  mocks.seatCount.mockResolvedValue(0);
});

describe('cloudSeats', () => {
  it('is the quantity subscribed on the Cloud prices', async () => {
    mocks.seatCount.mockResolvedValue(3);

    expect(await cloudSeats(billedDb(), ORG)).toBe(3);
  });

  it('is zero for an org with no synced subscription', async () => {
    expect(await cloudSeats(fakeDb({ orgs: [{ id: ORG, stripe_customer_id: null }] }), ORG)).toBe(0);
  });

  it('is unlimited for an allowlisted org without asking Stripe', async () => {
    mocks.env.CLOUD_ORG_IDS = `other, ${ORG}`;

    expect(await cloudSeats(billedDb(), ORG)).toBe(Infinity);
    expect(mocks.seatCount).not.toHaveBeenCalled();
  });

  it('is zero when no Cloud price is configured', async () => {
    delete mocks.env.STRIPE_PRICE_CLOUD_MONTHLY;
    delete mocks.env.STRIPE_PRICE_CLOUD_ANNUAL;

    expect(await cloudSeats(billedDb(), ORG)).toBe(0);
    expect(mocks.seatCount).not.toHaveBeenCalled();
  });
});

const members = (...roles: string[]) => roles.map((role, i) => ({ org_id: ORG, user_id: `u${i}`, role }));

const teamDb = (...roles: string[]) => fakeDb({ orgs: [{ id: ORG, stripe_customer_id: 'cus_1' }], orgs_members: members(...roles) });

describe('planStateOf', () => {
  const after = (input: { bypass: boolean; editors: number; seats: number }) => ({ cloudPlan: false, ...input, nowMs: AFTER_WINDOW });
  const during = (input: { bypass: boolean; editors: number; seats: number }) => ({ cloudPlan: false, ...input, nowMs: IN_WINDOW });

  it.each([
    ['one editor alone is free', { bypass: false, editors: 1, seats: 0 }, PlanState.SoloFree],
    ['an org with no editor is free', { bypass: false, editors: 0, seats: 0 }, PlanState.SoloFree],
    ['two editors with no subscription must pay', { bypass: false, editors: 2, seats: 0 }, PlanState.TeamUnpaid],
    ['a subscription makes it a paid team', { bypass: false, editors: 2, seats: 2 }, PlanState.TeamPaid],
    ['a subscribed owner alone is a paid team', { bypass: false, editors: 1, seats: 1 }, PlanState.TeamPaid],
    ['the bypass list wins over everything', { bypass: true, editors: 5, seats: 0 }, PlanState.Bypass]
  ])('after the free period, %s', (_name, input, state) => {
    expect(planStateOf(after(input))).toBe(state);
  });

  it.each([
    ['one editor is a free team', { bypass: false, editors: 1, seats: 0 }, PlanState.FreeTeam],
    ['two editors are a free team', { bypass: false, editors: 2, seats: 0 }, PlanState.FreeTeam],
    ['ten editors are a free team', { bypass: false, editors: 10, seats: 0 }, PlanState.FreeTeam],
    ['a subscription is still a paid team', { bypass: false, editors: 2, seats: 2 }, PlanState.TeamPaid],
    ['the bypass list still wins', { bypass: true, editors: 2, seats: 0 }, PlanState.Bypass]
  ])('during the free period, %s', (_name, input, state) => {
    expect(planStateOf(during(input))).toBe(state);
  });
});

describe('carry-on in the plan table', () => {
  it.each(Object.values(PlanState))('keeps work on the private repo of the person for everybody, on %s', (state) => {
    expect(allows({ state, editors: 1, seats: 0 }, CloudAction.CarryGithubRef, 'developer')).toBe(true);
  });

  it.each([
    [PlanState.SoloFree, false],
    [PlanState.FreeTeam, false],
    [PlanState.TeamUnpaid, false],
    [PlanState.TeamPaid, true],
    [PlanState.Bypass, true]
  ])('keeps work of a public repo with Feega only on a paid plan: %s is %s', (state, allowed) => {
    expect(allows({ state, editors: 1, seats: 0 }, CloudAction.CarryPrivateCopy, 'developer')).toBe(allowed);
  });
});

describe('PLAN_RULES', () => {
  const owner = 'owner';
  const member = 'developer';

  it.each([
    [PlanState.SoloFree, CloudAction.UseCloud, owner, true],
    [PlanState.SoloFree, CloudAction.ShareLink, owner, false],
    [PlanState.SoloFree, CloudAction.ShareOrg, owner, false],
    [PlanState.SoloFree, CloudAction.AddEditor, owner, false],
    [PlanState.TeamUnpaid, CloudAction.UseCloud, owner, true],
    [PlanState.TeamUnpaid, CloudAction.UseCloud, member, false],
    [PlanState.TeamUnpaid, CloudAction.ShareLink, owner, false],
    [PlanState.TeamUnpaid, CloudAction.ShareLink, member, false],
    [PlanState.TeamUnpaid, CloudAction.ShareOrg, owner, false],
    [PlanState.TeamUnpaid, CloudAction.AddEditor, owner, false],
    [PlanState.TeamPaid, CloudAction.UseCloud, member, true],
    [PlanState.TeamPaid, CloudAction.ShareLink, member, true],
    [PlanState.TeamPaid, CloudAction.ShareOrg, member, true],
    [PlanState.TeamPaid, CloudAction.AddEditor, owner, true],
    [PlanState.TeamPaid, CloudAction.AddEditor, member, false],
    [PlanState.SoloFree, CloudAction.ClientPreview, owner, false],
    [PlanState.TeamUnpaid, CloudAction.ClientPreview, owner, false],
    [PlanState.TeamPaid, CloudAction.ClientPreview, member, true],
    [PlanState.Bypass, CloudAction.ClientPreview, member, true],
    [PlanState.Bypass, CloudAction.UseCloud, member, true],
    [PlanState.Bypass, CloudAction.ShareOrg, member, true],
    [PlanState.Bypass, CloudAction.AddEditor, member, true],
    [PlanState.FreeTeam, CloudAction.UseCloud, member, true],
    [PlanState.FreeTeam, CloudAction.ShareLink, member, true],
    [PlanState.FreeTeam, CloudAction.ShareOrg, member, true],
    [PlanState.FreeTeam, CloudAction.ClientPreview, member, true],
    [PlanState.FreeTeam, CloudAction.AddEditor, owner, true],
    [PlanState.FreeTeam, CloudAction.AddEditor, member, false]
  ])('%s %s by %s is %s', (state, action, role, expected) => {
    expect(allows({ state, editors: 2, seats: 2 }, action, role as 'owner')).toBe(expected);
  });

  it('declares every action for every state', () => {
    for (const state of Object.values(PlanState)) {
      expect(Object.keys(PLAN_RULES[state]).sort()).toEqual(Object.values(CloudAction).sort());
    }
    expect(Object.values(Who)).toContain(PLAN_RULES[PlanState.SoloFree][CloudAction.UseCloud]);
  });
});

describe('refusalFor', () => {
  it('is nothing when the action is allowed', () => {
    expect(refusalFor({ state: PlanState.TeamPaid, editors: 2, seats: 2 }, CloudAction.ShareLink, 'developer')).toBeNull();
  });

  it.each([
    ['a solo free user', { state: PlanState.SoloFree, editors: 1, seats: 0 }, 'owner'],
    ['the owner of an unpaid team', { state: PlanState.TeamUnpaid, editors: 2, seats: 0 }, 'owner'],
    ['a member of an unpaid team', { state: PlanState.TeamUnpaid, editors: 2, seats: 0 }, 'developer']
  ])('asks for seats when %s shares a live link', (_name, plan, role) => {
    expect(refusalFor(plan, CloudAction.ShareLink, role as 'owner')).toBe(PlanRefusal.SeatsRequired);
  });

  it('asks for a team plan when org sharing is not allowed', () => {
    expect(refusalFor({ state: PlanState.SoloFree, editors: 1, seats: 0 }, CloudAction.ShareOrg, 'owner')).toBe(PlanRefusal.TeamRequired);
  });

  it('asks for Feega Cloud when a client preview is not allowed', () => {
    expect(refusalFor({ state: PlanState.SoloFree, editors: 1, seats: 0 }, CloudAction.ClientPreview, 'owner')).toBe(PlanRefusal.CloudRequired);
  });

  it('asks for seats when an unpaid team uses Cloud', () => {
    expect(refusalFor({ state: PlanState.TeamUnpaid, editors: 3, seats: 0 }, CloudAction.UseCloud, 'developer')).toBe(PlanRefusal.SeatsRequired);
  });
});

describe('planOf', () => {
  it('is solo free for an owner alone, without asking Stripe', async () => {
    const plan = await planOf(teamDb('owner'), ORG, AFTER_WINDOW);

    expect(plan).toEqual({ state: PlanState.SoloFree, editors: 1, seats: 0 });
  });

  it('counts viewers as free', async () => {
    const plan = await planOf(teamDb('owner', 'viewer', 'viewer'), ORG, AFTER_WINDOW);

    expect(plan.state).toBe(PlanState.SoloFree);
    expect(plan.editors).toBe(1);
  });

  it('is an unpaid team from the second editor on', async () => {
    const plan = await planOf(teamDb('owner', 'developer'), ORG, AFTER_WINDOW);

    expect(plan).toEqual({ state: PlanState.TeamUnpaid, editors: 2, seats: 0 });
  });

  it('is a paid team while the subscription is active', async () => {
    mocks.seatCount.mockResolvedValue(2);

    const plan = await planOf(teamDb('owner', 'admin'), ORG, AFTER_WINDOW);

    expect(plan).toEqual({ state: PlanState.TeamPaid, editors: 2, seats: 2 });
  });

  it('falls back to unpaid when the subscription is canceled or past due', async () => {
    mocks.seatCount.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
    const db = teamDb('owner', 'admin');

    expect((await planOf(db, ORG, AFTER_WINDOW)).state).toBe(PlanState.TeamPaid);
    expect((await planOf(db, ORG, AFTER_WINDOW)).state).toBe(PlanState.TeamUnpaid);
  });

  it('lowers to solo free when the extra editors leave an unsubscribed org', async () => {
    const db = teamDb('owner', 'developer');
    expect((await planOf(db, ORG, AFTER_WINDOW)).state).toBe(PlanState.TeamUnpaid);

    db.tables.orgs_members = members('owner');

    expect((await planOf(db, ORG, AFTER_WINDOW)).state).toBe(PlanState.SoloFree);
  });

  it('is bypass for a listed org with unlimited seats', async () => {
    mocks.env.CLOUD_ORG_IDS = ORG;

    const plan = await planOf(teamDb('owner', 'developer', 'developer'), ORG, AFTER_WINDOW);

    expect(plan.state).toBe(PlanState.Bypass);
    expect(paidSeats(plan)).toBe(Infinity);
  });
});

describe('planOf during the free period', () => {
  it('is a free team for any number of editors and viewers', async () => {
    const plan = await planOf(teamDb('owner', 'developer', 'admin', 'viewer', 'viewer'), ORG, IN_WINDOW);

    expect(plan).toEqual({ state: PlanState.FreeTeam, editors: 3, seats: 0 });
  });

  it('falls back by itself on the end date', async () => {
    const db = teamDb('owner', 'developer');

    expect((await planOf(db, ORG, IN_WINDOW)).state).toBe(PlanState.FreeTeam);
    expect((await planOf(db, ORG, AFTER_WINDOW)).state).toBe(PlanState.TeamUnpaid);
  });

  it('is over when the date in the environment is moved back, with no deploy', async () => {
    mocks.env.FREE_CLOUD_UNTIL = '2026-12-01';

    expect((await planOf(teamDb('owner'), ORG, IN_WINDOW)).state).toBe(PlanState.SoloFree);
  });

  it('is off when the variable is empty', async () => {
    mocks.env.FREE_CLOUD_UNTIL = '';

    expect((await planOf(teamDb('owner', 'developer'), ORG, IN_WINDOW)).state).toBe(PlanState.TeamUnpaid);
  });

  it('leaves a paid team and a bypass org as they are', async () => {
    mocks.seatCount.mockResolvedValue(2);
    expect((await planOf(teamDb('owner', 'admin'), ORG, IN_WINDOW)).state).toBe(PlanState.TeamPaid);

    mocks.env.CLOUD_ORG_IDS = ORG;
    expect((await planOf(teamDb('owner', 'admin'), ORG, IN_WINDOW)).state).toBe(PlanState.Bypass);
  });
});

describe('paidSeats', () => {
  it('gives a free team every seat', () => {
    expect(paidSeats({ state: PlanState.FreeTeam, editors: 5, seats: 0 })).toBe(Infinity);
  });

  it('is the paid seats of a paid team and nothing otherwise', () => {
    expect(paidSeats({ state: PlanState.TeamPaid, editors: 2, seats: 3 })).toBe(3);
    expect(paidSeats({ state: PlanState.TeamUnpaid, editors: 2, seats: 0 })).toBe(0);
    expect(paidSeats({ state: PlanState.SoloFree, editors: 1, seats: 0 })).toBe(0);
  });
});

describe('machine allowance by what the team pays', async () => {
  const { allowanceOf, PlanState, TrialMode } = await import('./plan');

  it('a paid credit plan opens machines with no Pro seat and passes the age check', () => {
    const allowance = allowanceOf(PlanState.SoloFree, TrialMode.Paid);

    expect(allowance.onCloudPlan).toBe(true);
    expect(allowance.skipsAccountAge).toBe(true);
  });

  it('Pro keeps its own allowance whatever the credits say', () => {
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Paid)).toBe(allowanceOf(PlanState.TeamPaid, TrialMode.Off));
  });

  it('neither Pro nor a paid plan: free use keeps the plan and age checks', () => {
    const allowance = allowanceOf(PlanState.SoloFree, TrialMode.Off);

    expect(allowance.onCloudPlan).toBe(false);
    expect(allowance.skipsAccountAge).toBe(false);
  });
});

describe('with credits on, no balance means no machine', async () => {
  const { allowanceOf, PlanState, TrialMode, CreditsSwitch } = await import('./plan');

  it('a Pro seat with no credits is sent to the plans', () => {
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Off, CreditsSwitch.On).onCloudPlan).toBe(false);
  });

  it('a Pro seat with no credits is told its credits are used, a team without a plan is not', () => {
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Off, CreditsSwitch.On).outOfCredits).toBe(true);
    expect(allowanceOf(PlanState.SoloFree, TrialMode.Off, CreditsSwitch.On).outOfCredits).toBeFalsy();
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.On, CreditsSwitch.On).outOfCredits).toBeFalsy();
  });

  it('a Pro seat with credits or trial credits opens as before', () => {
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Paid, CreditsSwitch.On).onCloudPlan).toBe(true);
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.On, CreditsSwitch.On).onCloudPlan).toBe(true);
  });

  it('keeps the owner teams outside the rule', () => {
    expect(allowanceOf(PlanState.Bypass, TrialMode.Off, CreditsSwitch.On).onCloudPlan).toBe(true);
  });

  it('changes nothing while credits are off', () => {
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Off, CreditsSwitch.Off).onCloudPlan).toBe(true);
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Off).onCloudPlan).toBe(true);
  });
});

describe('people at once in allowanceOf', async () => {
  const { allowanceOf, PlanState, TrialMode, CreditsSwitch, PEOPLE_WITHOUT_TIER } = await import('./plan');
  const { ENTITLEMENT_OF_PRICE } = await import('$lib/credit-plans');

  it.each([
    [20, 3],
    [50, 5],
    [100, 10]
  ])('sets peopleAtOnce from the %i tier to %i on a credit plan', (price, people) => {
    const allowance = allowanceOf(PlanState.CloudPaid, TrialMode.Paid, CreditsSwitch.On, ENTITLEMENT_OF_PRICE[price]);

    expect(allowance.peopleAtOnce).toBe(people);
  });

  it('uses PEOPLE_WITHOUT_TIER for bypass, team, and free plans and keeps the max with a tier', () => {
    expect(allowanceOf(PlanState.Bypass, TrialMode.Off).peopleAtOnce).toBe(PEOPLE_WITHOUT_TIER[PlanState.Bypass]);
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Off).peopleAtOnce).toBe(PEOPLE_WITHOUT_TIER[PlanState.TeamPaid]);
    expect(allowanceOf(PlanState.TeamPaid, TrialMode.Paid, CreditsSwitch.On, ENTITLEMENT_OF_PRICE[20]).peopleAtOnce).toBe(PEOPLE_WITHOUT_TIER[PlanState.TeamPaid]);
    expect(allowanceOf(PlanState.SoloFree, TrialMode.Off).peopleAtOnce).toBe(PEOPLE_WITHOUT_TIER[PlanState.SoloFree]);
    expect(allowanceOf(PlanState.CloudPaid, TrialMode.Paid).peopleAtOnce).toBe(PEOPLE_WITHOUT_TIER[PlanState.CloudPaid]);
  });
});

