import { env } from '$env/dynamic/private';
import { HostAction } from '../../../../packages/share-protocol/src/host-proof';
import { provenHost } from '../routines/host-routines';
import { expoApi, EXPO_BASE } from './expo-api';
import { pushDb, dbPushStore } from './push-db';
import type { Owner, PushDeps } from './push-owner';
import type { ReceiptDeps } from './receipts';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const expo = () => expoApi({ fetcher: (url, init) => fetch(url, init), sleep, base: env.EXPO_PUSH_URL || EXPO_BASE, accessToken: env.EXPO_ACCESS_TOKEN });

export async function provenOwner(id: string, proof: string): Promise<Owner | Response> {
  const host = await provenHost(pushDb(), id, proof, Date.now(), HostAction.Push);

  return host instanceof Response ? host : { userId: host.owner_user_id, orgId: host.org_id };
}

export const livePush = (): PushDeps => ({
  store: dbPushStore(),
  expo: expo(),
  now: Date.now
});

export const liveReceipts = (): ReceiptDeps => ({ store: dbPushStore(), expo: expo(), now: Date.now });
