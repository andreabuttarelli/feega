export enum PurchaseMode {
  Store = 'store',
  Preview = 'preview',
  Unavailable = 'unavailable'
}

export type PurchaseKeys = { ios?: string; android?: string; test?: string };

type Runtime = { os: string; expoGo: boolean; keys: PurchaseKeys };

export type PurchaseSetup = { mode: PurchaseMode; key: string | null };

const KEY_OF_OS: Record<string, keyof PurchaseKeys> = { ios: 'ios', android: 'android' };

const UNAVAILABLE: PurchaseSetup = { mode: PurchaseMode.Unavailable, key: null };

const usable = (key: string | undefined): string | null => key?.trim() || null;

export function purchaseModeOf({ os, expoGo, keys }: Runtime): PurchaseSetup {
  if (expoGo) {
    const test = usable(keys.test);

    return test ? { mode: PurchaseMode.Preview, key: test } : UNAVAILABLE;
  }

  const platformKey = KEY_OF_OS[os];
  const key = platformKey ? usable(keys[platformKey]) : null;

  return key ? { mode: PurchaseMode.Store, key } : UNAVAILABLE;
}

export const PURCHASE_KEYS: PurchaseKeys = {
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  test: process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY
};
