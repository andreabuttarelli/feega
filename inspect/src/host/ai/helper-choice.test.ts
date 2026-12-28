import { describe, expect, it } from 'vitest';
import { AcpId, Billing, billingOf } from './acp-agents';
import { helperAllowed, pickHelper, unmet, type Offer } from './helper-choice';

const offer = (provider: string, billing: Billing, allowed: boolean): Offer => ({ provider, label: provider.toUpperCase(), billing, allowed, modelConfig: 'model', effortConfig: 'effort', models: [{ id: 'fast', name: 'Fast one' }, { id: 'big', name: 'Big' }], efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] });

const offers = [offer('claude', Billing.Subscription, true), offer('codex', Billing.Subscription, true), offer('opencode', Billing.ByUse, false)];

describe('pickHelper', () => {
  it('uses the chat provider when nothing is asked', () => {
    expect(pickHelper({}, 'claude', offers)).toEqual({ ok: true, provider: 'claude', chosen: {}, explicit: false });
  });

  it('maps provider, model and reasoning to launch settings', () => {
    expect(pickHelper({ provider: 'Codex', model: 'Fast one', effort: 'HIGH' }, 'claude', offers)).toEqual({ ok: true, provider: 'codex', chosen: { model: 'fast', effort: 'high' }, explicit: true });
  });

  it('lists valid models on a wrong model', () => {
    const picked = pickHelper({ provider: 'codex', model: 'nope' }, 'claude', offers);

    expect(picked).toEqual({ ok: false, error: expect.stringContaining('Valid models: fast (Fast one), big (Big)') });
  });

  it('lists valid providers on an unknown provider', () => {
    expect(pickHelper({ provider: 'x' }, 'claude', offers)).toEqual({ ok: false, error: expect.stringContaining('claude, codex, opencode') });
  });

  it('refuses a provider billed by use until turned on', () => {
    expect(pickHelper({ provider: 'opencode' }, 'claude', offers)).toEqual({ ok: false, error: expect.stringContaining('billed by use') });
  });

  it('lets the chat keep its own provider when billed by use', () => {
    expect(pickHelper({ model: 'big' }, 'opencode', offers)).toMatchObject({ ok: true, provider: 'opencode' });
  });

  it('starts a provider alone with its default model when its models are not known yet', () => {
    const unknown = [{ ...offer('codex', Billing.Subscription, true), models: [], efforts: [], unknown: 'still starting, ask again' }];

    expect(pickHelper({ provider: 'codex' }, 'claude', unknown)).toMatchObject({ ok: true, provider: 'codex', chosen: {} });
    expect(pickHelper({ provider: 'codex', model: 'big' }, 'claude', unknown)).toEqual({ ok: false, error: expect.stringContaining('not known yet') });
  });

  it('refuses a provider that is not signed in', () => {
    const down = [{ ...offer('codex', Billing.Subscription, true), unavailable: 'sign in first' }];

    expect(pickHelper({ provider: 'codex' }, 'claude', down)).toEqual({ ok: false, error: expect.stringContaining('sign in first') });
  });
});

describe('what the provider reports', () => {
  it('never shows an empty list', () => {
    const bare = [{ ...offer('claude', Billing.Subscription, true), models: [] }];

    expect(pickHelper({ model: 'big' }, 'claude', bare)).toEqual({ ok: false, error: expect.stringContaining('none reported') });
  });

  it('passes a level the default model lacks through when a model is chosen', () => {
    expect(pickHelper({ model: 'big', effort: 'max' }, 'claude', offers)).toMatchObject({ ok: true, chosen: { model: 'big', effort: 'max' } });
    expect(pickHelper({ effort: 'max' }, 'claude', offers)).toMatchObject({ ok: false });
  });

  it('refuses a launch that the provider silently changed', () => {
    const configs = [{ id: 'effort', name: 'Effort', category: 'thought_level' as never, current: 'low', values: [{ id: 'low', name: 'Low', description: '' }] }];

    expect(unmet({ effort: 'max' }, configs)).toContain('on "low". Valid: low (Low)');
    expect(unmet({ effort: 'low' }, configs)).toBeNull();
  });
});

describe('spending permission', () => {
  it('is off by use and on for subscriptions until set', () => {
    expect(helperAllowed(Billing.ByUse, undefined)).toBe(false);
    expect(helperAllowed(Billing.Subscription, undefined)).toBe(true);
    expect(helperAllowed(Billing.ByUse, true)).toBe(true);
  });

  it('treats an API key in the environment as by use', () => {
    expect(billingOf(AcpId.Claude, { ANTHROPIC_API_KEY: 'x' })).toBe(Billing.ByUse);
    expect(billingOf(AcpId.Claude, {})).toBe(Billing.Subscription);
    expect(billingOf(AcpId.Feega, {})).toBe(Billing.ByUse);
  });
});
