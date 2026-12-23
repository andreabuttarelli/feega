import type { Unsubscribe } from './types';

type Wire = { kind: string; [field: string]: any };

export type PhoneAuth =
  | { kind: 'prove'; deviceId: string; hostId: string; sign: (text: string) => string }
  | { kind: 'enroll'; token: string; name: string; publicKey: string };

export type Where = { addresses: string[]; port: number; label: string; local: string };

export type Authed = { deviceId: string; where: Where };

export type AuthIo = { say: (message: Wire) => void; listen: (handle: (message: Wire) => void) => Unsubscribe };

export const PROOF_DOMAIN = 'feega-phone-v1';
const ANSWER_TIMEOUT_MS = 10_000;
const SILENT = 'The computer did not answer. Is Feega open on it?';

export const proofText = (hostId: string, deviceId: string, challenge: string): string => `${PROOF_DOMAIN}\n${hostId}\n${deviceId}\n${challenge}`;

const REFUSAL: Record<string, string> = {
  'unknown-device': 'This computer removed this phone. Scan its code again.',
  removed: 'This computer removed this phone. Scan its code again.',
  'bad-proof': 'This computer did not accept this phone. Scan its code again.',
  'bad-token': 'This code expired. A code works once, for two minutes. On your computer, open Feega, go to Phone and show a new code.',
  'bad-key': 'This phone could not make a key. Scan the code again.',
  'host-changed': "This computer's identity changed. Scan its code again.",
  'host-too-old': 'Update Feega on your computer.'
};

const UNKNOWN_REFUSAL = 'The computer refused this phone. Scan its code again.';

const EXPIRED_CODE = 'bad-token';

export class PairingLost extends Error {
  constructor(readonly reason: string) {
    super(REFUSAL[reason] ?? UNKNOWN_REFUSAL);
  }
}

export const isExpiredCode = (error: unknown): boolean => error instanceof PairingLost && error.reason === EXPIRED_CODE;

export function handshake(auth: PhoneAuth, io: AuthIo, timeoutMs: number = ANSWER_TIMEOUT_MS): Promise<Authed> {
  return new Promise((resolve, reject) => {
    const finish = (settle: () => void) => (clearTimeout(timer), stop(), settle());
    const timer = setTimeout(() => finish(() => reject(new Error(SILENT))), timeoutMs);
    const stop = io.listen((message) => {
      if (message.kind === 'phone-refused') {
        finish(() => reject(new PairingLost(String(message.reason))));

        return;
      }

      if (auth.kind === 'prove' && message.kind === 'phone-challenge') {
        io.say({ kind: 'phone-proof', signature: auth.sign(proofText(auth.hostId, auth.deviceId, String(message.challenge))) });

        return;
      }

      if (auth.kind === 'prove' && message.kind === 'phone-ready') {
        finish(() => resolve({ deviceId: auth.deviceId, where: whereOf(message) }));

        return;
      }

      if (auth.kind === 'enroll' && message.kind === 'phone-enrolled') {
        finish(() => resolve({ deviceId: String(message.deviceId), where: whereOf(message) }));
      }
    });

    auth.kind === 'enroll' && io.say({ kind: 'phone-enroll', token: auth.token, name: auth.name, publicKey: auth.publicKey });
  });
}

const whereOf = (message: Wire): Where => ({ addresses: message.addresses ?? [], port: message.port, label: message.label ?? '', local: message.local ?? '' });
