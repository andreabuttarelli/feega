import { describe, expect, it } from 'vitest';
import { Runtime } from '$lib/cloud/client/runtime';
import { Availability, availabilityOf, credentialsOf, capsOf, defaultRuntimeOf, agent37RegionOf, providerKindOf } from './config';
import { Agent37Region } from './agent37-provider';
import { ProviderKind } from './provider';

const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

const ready = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team_1', VERCEL_SANDBOX_PROJECT_ID: 'prj_1' };

describe('who may use a sandbox', () => {
  it('is off for everyone when the allow-list is absent', () => {
    expect(availabilityOf(ORG, { ...ready, SANDBOX_ORG_IDS: '' })).toBe(Availability.NotAllowed);
    expect(availabilityOf(ORG, {})).toBe(Availability.NotAllowed);
  });

  it('is on only for the orgs in SANDBOX_ORG_IDS', () => {
    expect(availabilityOf(ORG, ready)).toBe(Availability.Open);
    expect(availabilityOf(OTHER, ready)).toBe(Availability.NotAllowed);
    expect(availabilityOf(OTHER, { ...ready, SANDBOX_ORG_IDS: ` ${OTHER} , ${ORG}` })).toBe(Availability.Open);
  });

  it('is on for every org when SANDBOX_ORG_IDS is *', () => {
    expect(availabilityOf(OTHER, { ...ready, SANDBOX_ORG_IDS: '*' })).toBe(Availability.Open);
    expect(availabilityOf(OTHER, { ...ready, SANDBOX_ORG_IDS: '*', SANDBOX_KILL: '1' })).toBe(Availability.Killed);
  });

  it('ignores CLOUD_ORG_IDS, which is the billing bypass', () => {
    expect(availabilityOf(OTHER, { ...ready, CLOUD_ORG_IDS: OTHER })).toBe(Availability.NotAllowed);
  });

  it('is off for everyone while the kill switch is on', () => {
    expect(availabilityOf(ORG, { ...ready, SANDBOX_KILL: '1' })).toBe(Availability.Killed);
  });

  it('is unconfigured without the provider token, team and project', () => {
    expect(availabilityOf(ORG, { SANDBOX_ORG_IDS: ORG })).toBe(Availability.Unconfigured);
    expect(availabilityOf(ORG, { ...ready, VERCEL_SANDBOX_TEAM_ID: '' })).toBe(Availability.Unconfigured);
  });
});

describe('the provider credentials', () => {
  it('come from VERCEL_SANDBOX_* and are null when one is missing', () => {
    expect(credentialsOf(ready)).toEqual({ token: 't', teamId: 'team_1', projectId: 'prj_1' });
    expect(credentialsOf({ ...ready, VERCEL_SANDBOX_TOKEN: undefined })).toBeNull();
  });
});

describe('the org spend caps', () => {
  it('default to a small daily and monthly figure in micro-dollars', () => {
    expect(capsOf({})).toEqual({ dailyMicros: 2_000_000, monthlyMicros: 20_000_000 });
  });

  it('can be set in dollars from the environment', () => {
    expect(capsOf({ SANDBOX_DAILY_CAP_USD: '1.5', SANDBOX_MONTHLY_CAP_USD: '9' })).toEqual({ dailyMicros: 1_500_000, monthlyMicros: 9_000_000 });
  });

  it('fall back to the default for a value that is not a positive number', () => {
    expect(capsOf({ SANDBOX_DAILY_CAP_USD: 'abc', SANDBOX_MONTHLY_CAP_USD: '-3' })).toEqual({ dailyMicros: 2_000_000, monthlyMicros: 20_000_000 });
  });
});

describe('which runtime is the default', () => {
  it('is the sandbox unless CLOUD_DEFAULT_RUNTIME says browser', () => {
    expect(defaultRuntimeOf({})).toBe(Runtime.Sandbox);
    expect(defaultRuntimeOf({ CLOUD_DEFAULT_RUNTIME: 'sandbox' })).toBe(Runtime.Sandbox);
    expect(defaultRuntimeOf({ CLOUD_DEFAULT_RUNTIME: 'browser' })).toBe(Runtime.BrowserVm);
    expect(defaultRuntimeOf({ CLOUD_DEFAULT_RUNTIME: 'nonsense' })).toBe(Runtime.Sandbox);
  });
});

describe('which provider runs the sandboxes', () => {
  it('is Vercel unless the setting names Agent37', () => {
    expect(providerKindOf({})).toBe(ProviderKind.Vercel);
    expect(providerKindOf({ SANDBOX_PROVIDER: 'nonsense' })).toBe(ProviderKind.Vercel);
    expect(providerKindOf({ SANDBOX_PROVIDER: 'agent37' })).toBe(ProviderKind.Agent37);
  });

  it('needs the key of the chosen provider and not the other one', () => {
    const agent37 = { SANDBOX_ORG_IDS: ORG, SANDBOX_PROVIDER: 'agent37' };

    expect(availabilityOf(ORG, { ...ready, SANDBOX_PROVIDER: 'agent37' })).toBe(Availability.Unconfigured);
    expect(availabilityOf(ORG, { ...agent37, AGENT37_API_KEY: 'sk_live_x' })).toBe(Availability.Open);
    expect(availabilityOf(ORG, { ...agent37, ...ready, SANDBOX_PROVIDER: 'vercel' })).toBe(Availability.Open);
  });

  it('runs Agent37 in Europe unless told otherwise', () => {
    expect(agent37RegionOf({})).toBe(Agent37Region.Eu);
    expect(agent37RegionOf({ AGENT37_REGION: 'us' })).toBe(Agent37Region.Us);
    expect(agent37RegionOf({ AGENT37_REGION: 'moon' })).toBe(Agent37Region.Eu);
  });
});
