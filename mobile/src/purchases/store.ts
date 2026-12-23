import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import Purchases, { INTRO_ELIGIBILITY_STATUS, PURCHASES_ERROR_CODE, type PurchasesPackage } from 'react-native-purchases';
import { PURCHASE_KEYS, PurchaseMode, purchaseModeOf, type PurchaseSetup } from './mode';

export const CREDITS_ENTITLEMENT = 'credits';
export const CREDITS_OFFERING = 'credits';

export enum PurchaseResult {
  Bought = 'bought',
  Cancelled = 'cancelled'
}

export const purchaseSetup = (): PurchaseSetup =>
  purchaseModeOf({ os: Platform.OS, expoGo: Constants.executionEnvironment === ExecutionEnvironment.StoreClient, keys: PURCHASE_KEYS });

let loggedInAs: string | null = null;

export async function openStore(orgId: string): Promise<PurchaseMode> {
  const { mode, key } = purchaseSetup();
  if (!key) {
    return mode;
  }

  if (!(await Purchases.isConfigured())) {
    Purchases.configure({ apiKey: key });
  }

  if (loggedInAs !== orgId) {
    await Purchases.logIn(orgId);
    loggedInAs = orgId;
  }

  return mode;
}

export async function openGuestStore(): Promise<PurchaseMode> {
  const { mode, key } = purchaseSetup();
  if (key && !(await Purchases.isConfigured())) {
    Purchases.configure({ apiKey: key });
  }

  return mode;
}

export async function closeStore(): Promise<void> {
  loggedInAs = null;
  if (await Purchases.isConfigured()) {
    await Purchases.logOut().catch(() => undefined);
  }
}

export async function packagesOnOffer(): Promise<PurchasesPackage[]> {
  const offerings = await Purchases.getOfferings();

  return offerings.all[CREDITS_OFFERING]?.availablePackages ?? [];
}

export async function trialEligible(packages: PurchasesPackage[]): Promise<ReadonlySet<string>> {
  const ids = packages.filter((item) => item.product.introPrice).map((item) => item.product.identifier);
  if (Platform.OS === 'android' || !ids.length) {
    return new Set(ids);
  }

  const found = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids);

  return new Set(ids.filter((id) => found[id]?.status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE));
}

const hasCredits = (info: { entitlements: { active: Record<string, unknown> } }): boolean => CREDITS_ENTITLEMENT in info.entitlements.active;

export async function buy(item: PurchasesPackage): Promise<PurchaseResult> {
  try {
    await Purchases.purchasePackage(item);

    return PurchaseResult.Bought;
  } catch (error) {
    if ((error as { code?: unknown }).code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) {
      return PurchaseResult.Cancelled;
    }

    throw error;
  }
}

export async function restore(): Promise<boolean> {
  return hasCredits(await Purchases.restorePurchases());
}

export async function holdsCredits(): Promise<boolean> {
  return hasCredits(await Purchases.getCustomerInfo());
}
