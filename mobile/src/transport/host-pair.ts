export type PairingOffer = { host: string; port: number; token: string; hostKey: string; hostId: string; local: string; label: string };

export type Computer = { id: string; label: string; deviceId: string; hostId: string; hostKey: string; port: number; addresses: string[] };

const PAIR_SCHEME = 'feega:';
const PAIR_HOST = 'pair';
const ADDRESSES_KEPT = 4;

export function parsePairing(text: string): PairingOffer | null {
  try {
    const url = new URL(text);
    const host = url.searchParams.get('host');
    const port = Number(url.searchParams.get('port'));
    const token = url.searchParams.get('token');
    const hostKey = url.searchParams.get('hk');
    const hostId = url.searchParams.get('hid');
    if (url.protocol !== PAIR_SCHEME || url.hostname !== PAIR_HOST || !host || !token || !hostKey || !hostId || !Number.isInteger(port) || port <= 0) {
      return null;
    }

    return { host, port, token, hostKey, hostId, local: url.searchParams.get('local') ?? '', label: url.searchParams.get('label') ?? host };
  } catch {
    return null;
  }
}

export const mergeAddresses = (first: string[], known: string[]): string[] => [...new Set([...first, ...known].filter(Boolean))].slice(0, ADDRESSES_KEPT);

export const computerOf = (offer: PairingOffer, deviceId: string, reported: { addresses: string[]; local: string; label: string; port: number }): Computer => ({
  id: offer.hostId,
  label: reported.label || offer.label,
  deviceId,
  hostId: offer.hostId,
  hostKey: offer.hostKey,
  port: reported.port,
  addresses: mergeAddresses([offer.host], mergeAddresses(reported.addresses, [reported.local || offer.local]))
});

export const socketUrls = (computer: Computer, query: string): string[] => computer.addresses.map((address) => `ws://${address}:${computer.port}/phone?${query}`);
