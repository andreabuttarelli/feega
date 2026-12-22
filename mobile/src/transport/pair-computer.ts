import type { DeviceKey } from './device-key';
import type { HostLink } from './host';
import { computerOf, type Computer, type PairingOffer } from './host-pair';
import type { SocketTarget } from './relay';

export type PairPorts = {
  key: (hostId: string) => Promise<DeviceKey>;
  open: (target: SocketTarget) => Promise<HostLink>;
  deviceName: () => string;
};

const NOT_CONFIRMED = 'The computer did not confirm the pairing.';

export async function pairComputer(offer: PairingOffer, ports: PairPorts): Promise<Computer> {
  const key = await ports.key(offer.hostId);
  const urls = [offer.host, offer.local].filter(Boolean).map((address) => `ws://${address}:${offer.port}/phone?enroll=1`);
  let paired: Computer | null = null;

  const link = await ports.open({
    url: urls[0],
    alternates: urls.slice(1),
    seal: { hostKey: offer.hostKey, hostId: offer.hostId },
    phone: {
      auth: { kind: 'enroll', token: offer.token, name: ports.deviceName(), publicKey: key.publicKey },
      done: (authed) => void (paired = computerOf(offer, authed.deviceId, authed.where))
    }
  });
  link.close?.();

  if (!paired) {
    throw new Error(NOT_CONFIRMED);
  }

  return paired;
}
