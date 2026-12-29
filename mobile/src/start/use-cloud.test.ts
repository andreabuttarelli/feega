import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Reach } from '../account';
import { ManagedOn } from '../purchases/credit-plan';
import { PaywallView } from '../purchases/paywall';

const router = { push: vi.fn(), replace: vi.fn(), navigate: vi.fn() };
const PAID = { orgId: 'org', canBuy: true, managedOn: ManagedOn.Web };
let billing = { view: PaywallView.ManagedOnWeb, plan: PAID as typeof PAID | null };

vi.mock('expo-router', () => ({ router }));
vi.mock('../app-state', () => ({ useApp: () => ({ session: {}, account: { reach: Reach.Ok, account: {} } }) }));
vi.mock('../purchases/billing', () => ({ useBilling: () => billing }));

const { useCloud } = await import('./use-cloud');

const moved = () => [...router.push.mock.calls, ...router.replace.mock.calls, ...router.navigate.mock.calls].map(([to]) => to);

describe('Start in Cloud', () => {
  beforeEach(() => vi.clearAllMocks());

  it('takes a person who already pays to their projects', () => {
    billing = { view: PaywallView.ManagedOnWeb, plan: PAID };
    useCloud().go();

    expect(moved()).toEqual(['/projects']);
  });

  it('never offers checkout while the plan is still unknown', () => {
    billing = { view: PaywallView.Unreachable, plan: null };
    useCloud().go();

    expect(moved()).toEqual(['/projects']);
  });
});
