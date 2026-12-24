import { loadDeviceKey, type SecretStore } from './device-key';
import type { OwnerDevice } from './owner-claim';

const DEVICE_PREFIX = 'feega.phone-device.';

const slot = (hostId: string) => `${DEVICE_PREFIX}${hostId}`;

export type Enrolling = { token: string };

export type PhoneOwner = { device?: OwnerDevice; claimed: (deviceId: string | null) => void; forget: () => Promise<void> };

export async function phoneOwner(store: SecretStore, hostId: string, enrolling: Enrolling | null, name: string): Promise<PhoneOwner> {
  const kept = await store.get(slot(hostId));
  const key = enrolling || kept ? await loadDeviceKey(store, hostId) : null;
  const claimed = (deviceId: string | null) => void (deviceId && store.set(slot(hostId), deviceId));
  const forget = () => store.remove(slot(hostId));

  if (key && enrolling) {
    return { device: { kind: 'enroll', token: enrolling.token, name, publicKey: key.publicKey }, claimed, forget };
  }

  return { device: key && kept ? { kind: 'prove', deviceId: kept, hostId, sign: key.sign } : undefined, claimed, forget };
}
