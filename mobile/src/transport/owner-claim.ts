import { proofText, type AuthIo } from './phone-auth';

const HELLO = 'owner-hello';
const READY = 'owner-ready';
const REFUSED = 'owner-refused';
const ENROLL = 'owner-enroll';
const ENROLLED = 'owner-enrolled';
const CHALLENGE = 'owner-challenge';
const PROOF = 'owner-proof';
const ANSWER_TIMEOUT_MS = 8000;
const SILENT = 'The computer did not answer.';
const SCAN_AGAIN = 'Scan the code on your computer again.';
const SCAN_ONCE = 'Scan the code on your computer to connect it.';
const NOT_CONFIGURED = 'not-configured';
const UNKNOWN_DEVICE = 'unknown-device';

const WHY: Record<string, string> = {
  'not-configured': 'This computer cannot confirm you own it. Update Feega on it.',
  'not-sealed': 'This computer needs to be updated before it can chat over the internet.',
  guest: 'Sign in with the account that owns this computer.',
  'not-the-owner': 'Only the account that owns this computer can chat with it from outside.',
  replayed: 'That sign-in was already used. Try again.',
  'unknown-device': 'This computer removed this phone. Scan its code again.',
  'device-required': SCAN_AGAIN,
  'bad-token': 'This code expired. A code works once, for two minutes. Scan the new one on your computer.',
  'bad-proof': SCAN_AGAIN,
  'bad-key': SCAN_AGAIN
};

const FALLBACK_WHY = 'This computer refused the connection.';

const NEEDS_NEW_SCAN: ReadonlySet<string> = new Set(['unknown-device', 'device-required', 'bad-proof', 'bad-key']);

const JOIN_NEEDS_SCAN: ReadonlySet<string> = new Set(['device-required', 'bad-token']);

export class OwnerRefused extends Error {
  readonly needsNewScan: boolean;

  constructor(
    readonly reason: string,
    device?: OwnerDevice
  ) {
    const scanOnce = device?.kind === 'join' && JOIN_NEEDS_SCAN.has(reason);
    super(scanOnce ? SCAN_ONCE : (WHY[reason] ?? FALLBACK_WHY));
    this.needsNewScan = scanOnce || NEEDS_NEW_SCAN.has(reason);
  }
}

export type OwnerDevice = { kind: 'join'; name: string; publicKey: string } | { kind: 'enroll'; token: string; name: string; publicKey: string } | { kind: 'prove'; deviceId: string; hostId: string; sign: (text: string) => string; name: string; publicKey: string };

export type Claimed = { deviceId: string | null };

type Wire = { kind: string; [field: string]: any };

const openingOf = (grant: string, device?: OwnerDevice): Wire => {
  if (device?.kind === 'join') {
    return { kind: ENROLL, grant, name: device.name, publicKey: device.publicKey };
  }

  if (device?.kind === 'enroll') {
    return { kind: ENROLL, grant, token: device.token, name: device.name, publicKey: device.publicKey };
  }

  return device ? { kind: HELLO, grant, device: device.deviceId } : { kind: HELLO, grant };
};

export function claimOwner(grant: string, io: AuthIo, options: { device?: OwnerDevice; timeoutMs?: number } = {}): Promise<Claimed> {
  const { device, timeoutMs = ANSWER_TIMEOUT_MS } = options;

  return new Promise((resolve, reject) => {
    let deviceId: string | null = device?.kind === 'prove' ? device.deviceId : null;
    let rejoining = false;
    const finish = (settle: () => void) => (clearTimeout(timer), stop(), settle());
    const timer = setTimeout(() => finish(() => reject(new Error(SILENT))), timeoutMs);
    const stop = io.listen((message) => {
      if (message.kind === ENROLLED) {
        deviceId = String(message.deviceId);
      }
      if (message.kind === CHALLENGE && device?.kind === 'prove') {
        io.say({ kind: PROOF, signature: device.sign(proofText(device.hostId, device.deviceId, String(message.challenge))) });
      }
      if (message.kind === READY) {
        finish(() => resolve({ deviceId }));
      }
      if (message.kind !== REFUSED) {
        return;
      }

      if (device?.kind === 'prove' && message.reason === UNKNOWN_DEVICE && !rejoining) {
        rejoining = true;
        deviceId = null;
        io.say(openingOf(grant, { kind: 'join', name: device.name, publicKey: device.publicKey }));

        return;
      }

      if (device?.kind === 'join' && message.reason === NOT_CONFIGURED) {
        io.say({ kind: HELLO, grant });

        return;
      }

      finish(() => reject(new OwnerRefused(rejoining ? UNKNOWN_DEVICE : String(message.reason), device)));
    });

    io.say(openingOf(grant, device));
  });
}
