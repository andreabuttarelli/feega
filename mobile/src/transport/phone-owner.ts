import { visitClaim, visitText } from '../../../packages/share-protocol/src/visit-device';
import { loadDeviceKey, type SecretStore } from './device-key';
import type { OwnerDevice } from './owner-claim';

const DEVICE_PREFIX = 'feega.phone-device.';

const VISIT_PREFIX = 'feega.visit-device.';

const slot = (hostId: string) => `${DEVICE_PREFIX}${hostId}`;
const visitSlot = (hostId: string) => `${VISIT_PREFIX}${hostId}`;

export type Enrolling = { token: string };

export type PhoneOwner = { device?: OwnerDevice; claimed: (deviceId: string | null) => void; forget: () => Promise<void> };

export async function phoneOwner(store: SecretStore, hostId: string, enrolling: Enrolling | null, name: string): Promise<PhoneOwner> {
  const kept = await store.get(slot(hostId));
  const key = await loadDeviceKey(store, hostId);
  const claimed = (deviceId: string | null) => {
    if (!deviceId) {
      return;
    }

    void store.set(slot(hostId), deviceId);
    void store.set(visitSlot(hostId), deviceId);
  };
  const forget = () => store.remove(slot(hostId));

  if (enrolling) {
    return { device: { kind: 'enroll', token: enrolling.token, name, publicKey: key.publicKey }, claimed, forget };
  }

  return { device: kept ? { kind: 'prove', deviceId: kept, hostId, sign: key.sign } : { kind: 'join', name, publicKey: key.publicKey }, claimed, forget };
}

export async function visitProof(store: SecretStore, hostId: string, nowMs: number): Promise<string | undefined> {
  const deviceId = (await store.get(visitSlot(hostId))) ?? (await store.get(slot(hostId)));
  if (!deviceId) {
    return undefined;
  }

  const { sign } = await loadDeviceKey(store, hostId);

  return visitClaim({ deviceId, stamp: nowMs, signature: sign(visitText(hostId, deviceId, nowMs)) });
}
