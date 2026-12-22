import type { AuthIo } from './phone-auth';

const HELLO = 'owner-hello';
const READY = 'owner-ready';
const REFUSED = 'owner-refused';
const ANSWER_TIMEOUT_MS = 8000;
const SILENT = 'The computer did not answer.';

const WHY: Record<string, string> = {
  'not-configured': 'This computer cannot confirm you own it. Update Feega on it.',
  'not-sealed': 'This computer needs to be updated before it can chat over the internet.',
  guest: 'Sign in with the account that owns this computer.',
  'not-the-owner': 'Only the account that owns this computer can chat with it from outside.',
  replayed: 'That sign-in was already used. Try again.'
};

const FALLBACK_WHY = 'This computer refused the connection.';

export class OwnerRefused extends Error {
  constructor(readonly reason: string) {
    super(WHY[reason] ?? FALLBACK_WHY);
  }
}

export function claimOwner(grant: string, io: AuthIo, timeoutMs: number = ANSWER_TIMEOUT_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (settle: () => void) => (clearTimeout(timer), stop(), settle());
    const timer = setTimeout(() => finish(() => reject(new Error(SILENT))), timeoutMs);
    const stop = io.listen((message) => {
      if (message.kind === READY) {
        finish(resolve);
      }
      if (message.kind === REFUSED) {
        finish(() => reject(new OwnerRefused(String(message.reason))));
      }
    });

    io.say({ kind: HELLO, grant });
  });
}
