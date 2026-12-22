import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { PurchasesPackage } from 'react-native-purchases';
import { Reach } from '../account';
import { useApp } from '../app-state';
import { fetchEntitlement, type Entitlement } from './entitlement';
import { PurchaseMode } from './mode';
import { needsPaywall } from './paywall';
import * as store from './store';

const SETTLE_ATTEMPTS = 5;
const SETTLE_DELAY_MS = 2000;

type Billing = {
  entitlement: Entitlement | null;
  mode: PurchaseMode;
  packages: PurchasesPackage[];
  busy: boolean;
  note: string;
  loadPackages: () => Promise<void>;
  buy: (item: PurchasesPackage) => Promise<void>;
  restore: () => Promise<void>;
};

const Ctx = createContext<Billing | null>(null);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function BillingProvider({ children }: { children: ReactNode }) {
  const { api, account, session } = useApp();
  const orgId = account?.reach === Reach.Ok ? account.account.orgId : null;
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [mode, setMode] = useState(PurchaseMode.Unavailable);
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const refresh = useCallback(async (): Promise<Entitlement | null> => {
    const current = api();
    const next = current && orgId ? await fetchEntitlement(current, orgId) : null;
    setEntitlement((previous) => next ?? previous);

    return next;
  }, [api, orgId]);

  useEffect(() => {
    if (!orgId || !session) {
      setEntitlement(null);
      setPackages([]);
      void store.closeStore();
      return;
    }

    void refresh();
    store.openStore(orgId).then(setMode, () => setMode(PurchaseMode.Unavailable));
  }, [orgId, session, refresh]);

  const loadPackages = useCallback(async () => {
    try {
      setPackages(await store.packagesOnOffer());
    } catch {
      setNote('could not load the plans, try again.');
    }
  }, []);

  const settle = useCallback(async () => {
    for (let attempt = 0; attempt < SETTLE_ATTEMPTS; attempt++) {
      const next = await refresh();
      if (next?.pro) {
        return;
      }

      await wait(SETTLE_DELAY_MS);
    }

    if (await store.holdsPro()) {
      setEntitlement((previous) => (previous ? { ...previous, pro: true, source: 'store' } : previous));
    }
  }, [refresh]);

  const run = useCallback(async (action: () => Promise<void>) => {
    setBusy(true);
    setNote('');
    try {
      await action();
    } catch {
      setNote('something went wrong. try again.');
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
        setNote(restored ? '' : 'no purchase to restore on this account.');
        restored && (await settle());
      }),
    [run, settle]
  );

  const value = useMemo(() => ({ entitlement, mode, packages, busy, note, loadPackages, buy, restore }), [entitlement, mode, packages, busy, note, loadPackages, buy, restore]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBilling(): Billing {
  const value = useContext(Ctx);
  if (!value) {
    throw new Error('useBilling outside BillingProvider');
  }

  return value;
}

export function useProGate(): () => boolean {
  const { entitlement } = useBilling();
  const router = useRouter();

  return useCallback(() => {
    if (!needsPaywall(entitlement)) {
      return true;
    }

    router.push('/paywall');

    return false;
  }, [entitlement, router]);
}
