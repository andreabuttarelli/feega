import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';
import { Reach } from '../account';
import { useApp } from '../app-state';
import { ManagedOn, fetchCreditPlan, type CreditPlan } from './credit-plan';
import { PurchaseMode } from './mode';
import { PaywallView, paywallViewOf } from './paywall';
import * as store from './store';

const SETTLE_ATTEMPTS = 5;
const SETTLE_DELAY_MS = 2000;

type Billing = {
  view: PaywallView;
  plan: CreditPlan | null;
  packages: PurchasesPackage[];
  trials: ReadonlySet<string>;
  busy: boolean;
  note: string;
  buy: (item: PurchasesPackage) => Promise<void>;
  restore: () => Promise<void>;
};

const NO_TRIALS: ReadonlySet<string> = new Set();

const Ctx = createContext<Billing | null>(null);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function BillingProvider({ children }: { children: ReactNode }) {
  const { api, account, session } = useApp();
  const orgId = account?.reach === Reach.Ok ? account.account.orgId : null;
  const [plan, setPlan] = useState<CreditPlan | null>(null);
  const [mode, setMode] = useState(PurchaseMode.Unavailable);
  const [packages, setPackages] = useState<PurchasesPackage[] | null>(null);
  const [trials, setTrials] = useState<ReadonlySet<string>>(NO_TRIALS);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const refresh = useCallback(async (): Promise<CreditPlan | null> => {
    const current = api();
    const next = current && orgId ? await fetchCreditPlan(current, orgId) : null;
    setPlan((previous) => next ?? previous);

    return next;
  }, [api, orgId]);

  const stock = useCallback(async (opened: PurchaseMode) => {
    const found = opened === PurchaseMode.Unavailable ? [] : await store.packagesOnOffer().catch(() => []);
    setTrials(await store.trialEligible(found).catch(() => NO_TRIALS));
    setPackages(found);
  }, []);

  useEffect(() => {
    if (!orgId || !session) {
      setPlan(null);
      setPackages(null);
      store
        .closeStore()
        .then(store.openGuestStore)
        .then(async (opened) => {
          setMode(opened);
          await stock(opened);
        })
        .catch(() => {
          setMode(PurchaseMode.Unavailable);
          setPackages([]);
        });
      return;
    }

    void refresh();
    store
      .openStore(orgId)
      .then(async (opened) => {
        setMode(opened);
        await stock(opened);
      })
      .catch(() => {
        setMode(PurchaseMode.Unavailable);
        setPackages([]);
      });
  }, [orgId, session, refresh, stock]);

  const settle = useCallback(async () => {
    for (let attempt = 0; attempt < SETTLE_ATTEMPTS; attempt++) {
      const next = await refresh();
      if (next?.managedOn === ManagedOn.Store) {
        return;
      }

      await wait(SETTLE_DELAY_MS);
    }

    if (await store.holdsCredits()) {
      setPlan((previous) => (previous ? { ...previous, managedOn: ManagedOn.Store } : previous));
    }
  }, [refresh]);

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setNote('');
    try {
      await action();
    } catch {
      setNote('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  const buy = useCallback(
    (item: PurchasesPackage) =>
      run(async () => {
        const result = await store.buy(item);
        result === store.PurchaseResult.Bought && (await settle());
      }),
    [run, settle]
  );

  const restore = useCallback(
    () =>
      run(async () => {
        const restored = await store.restore();
        setNote(restored ? '' : 'No purchase to restore on this account.');
        restored && (await settle());
      }),
    [run, settle]
  );

  const view = paywallViewOf({ plan, mode, offered: packages ? packages.length : null, signedIn: Boolean(orgId && session) });
  const value = useMemo(() => ({ view, plan, packages: packages ?? [], trials, busy, note, buy, restore }), [view, plan, packages, trials, busy, note, buy, restore]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBilling(): Billing {
  const value = useContext(Ctx);
  if (!value) {
    throw new Error('useBilling outside BillingProvider');
  }

  return value;
}
