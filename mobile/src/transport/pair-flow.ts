import { PHONE_LINK_PATH, keyPrintOf, parsePhoneLink } from '../../../packages/share-protocol/src/phone-link';
import { sealCrypto } from '../seal/seal-crypto';
import { ConnectionKind, type Connection } from './connect';
import type { Host } from './relay';

export const NOT_A_CODE = 'That is not a Feega code. Scan the one your computer shows.';
export const SIGN_IN_FIRST = 'Sign in first, with the account your computer uses.';
export const OTHER_ACCOUNT = 'This code is for another Feega account. Sign in with the account your computer uses.';
export const COMPUTER_OFF = 'Your computer is not running Feega right now. Open it, then scan again. Or work in Cloud.';
export const WRONG_COMPUTER = 'This is not the computer the code was made for. Scan the code again.';

export type Enrolling = { hostId: string; keyPrint: string; token: string };

export type PairPorts = {
  web: string;
  signedIn: () => boolean;
  hosts: () => Promise<Host[]>;
  enroll: (code: Enrolling | null) => void;
  use: (connection: Connection) => Promise<unknown>;
};

export class PairFailed extends Error {}

export const sealedPrint = (hostKey: string): string => keyPrintOf(hostKey, sealCrypto.sha256);

export const isPhonePageLink = (text: string, web: string): boolean => {
  try {
    const url = new URL(text.trim());
    const base = new URL(web);

    return url.origin === base.origin && url.pathname.replace(/\/+$/, '') === PHONE_LINK_PATH && url.search === '' && url.hash === '';
  } catch {
    return false;
  }
};

export async function pairFlow(text: string, ports: PairPorts): Promise<void> {
  const code = parsePhoneLink(text);
  if (!code || code.origin !== new URL(ports.web).origin) {
    throw new PairFailed(NOT_A_CODE);
  }

  if (!ports.signedIn()) {
    throw new PairFailed(SIGN_IN_FIRST);
  }

  const host = (await ports.hosts()).find((candidate) => candidate.id === code.hostId);
  if (!host) {
    throw new PairFailed(OTHER_ACCOUNT);
  }

  if (!host.online) {
    throw new PairFailed(COMPUTER_OFF);
  }

  ports.enroll({ hostId: code.hostId, keyPrint: code.keyPrint, token: code.token });
  try {
    await ports.use({ kind: ConnectionKind.Remote, hostId: host.id, name: host.name });
  } finally {
    ports.enroll(null);
  }
}
