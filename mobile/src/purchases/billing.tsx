import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';
import { Reach } from '../account';
import { GIVE_UP_MS, within } from './patience';
import { useApp } from '../app-state';
import { ManagedOn, PlanFetch, fetchCreditPlan, type CreditPlan } from './credit-plan';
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
  retry: () => void;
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
  const [planProblem, setPlanProblem] = useState<PlanFetch.Missing | PlanFetch.Failed | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const refresh = useCallback(async (): Promise<CreditPlan | null> => {
    const current = api();
    const reply = current && orgId ? await within(fetchCreditPlan(current, orgId), GIVE_UP_MS, { kind: PlanFetch.Failed } as const) : { kind: PlanFetch.Failed } as const;
    const next = reply.kind === PlanFetch.Ok ? reply.plan : null;
    setPlanProblem(reply.kind === PlanFetch.Ok ? null : reply.kind);
    setPlan((previous) => next ?? previous);

    return next;
  }, [api, orgId]);

  const stock = useCallback(async (opened: PurchaseMode) => {
    const found = opened === PurchaseMode.Unavailable ? [] : await within(store.packagesOnOffer(), GIVE_UP_MS, []);
    setTrials(await within(store.trialEligible(found), GIVE_UP_MS, NO_TRIALS));
    setPackages(found);
  }, []);

  useEffect(() => {
    if (!orgId || !session) {
      setPlan(null);
      setPackages(null);
      within(store.closeStore().then(store.openGuestStore), GIVE_UP_MS, PurchaseMode.Unavailable)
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
    within(store.openStore(orgId), GIVE_UP_MS, PurchaseMode.Unavailable)
      .then(async (opened) => {
        setMode(opened);
        await stock(opened);
      })
      .catch(() => {
        setMode(PurchaseMode.Unavailable);
        setPackages([]);
      });
  }, [orgId, session, refresh, stock, attempt]);

  useEffect(() => {
    setGaveUp(false);
    const timer = setTimeout(() => setGaveUp(true), GIVE_UP_MS);

    return () => clearTimeout(timer);
  }, [orgId, session, attempt]);

  useEffect(() => {
    const watch = AppState.addEventListener('change', (state) => state === 'active' && void refresh());

    return () => watch.remove();
  }, [refresh]);

  const retry = useCallback(() => {
    setPackages(null);
    setPlanProblem(null);
    setAttempt((count) => count + 1);
  }, []);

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

  const view = paywallViewOf({ plan, mode, offered: packages ? packages.length : null, signedIn: Boolean(orgId && session), gaveUp, planProblem });
  const value = useMemo(() => ({ view, plan, packages: packages ?? [], trials, busy, note, buy, restore, retry }), [view, plan, packages, trials, busy, note, buy, restore, retry]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBilling(): Billing {
  const value = useContext(Ctx);
  if (!value) {
    throw new Error('useBilling outside BillingProvider');
  }

  return value;
}
