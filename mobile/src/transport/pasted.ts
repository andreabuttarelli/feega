import { ConnectionKind, type Connection } from './connect';
import { parsePairing, type PairingOffer } from './host-pair';

const RELAY_LINK = /^https?:\/\/\S+\/__feega\/auth\?token=\S+$/;

export const NOT_A_LINK = 'That is not a Feega link. Copy the whole link your computer or host shows.';

export function pastedLink(text: string): PairingOffer | Connection | null {
  const link = text.trim();

  return RELAY_LINK.test(link) ? { kind: ConnectionKind.Link, link, name: new URL(link).host } : parsePairing(link);
}
