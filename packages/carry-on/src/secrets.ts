export type Change = { path: string; deleted: true } | { path: string; mode: string; base64: string };

export enum HeldReason {
  EnvFile = 'env-file',
  KeyFile = 'key-file',
  Content = 'secret-looking-content',
  TooBig = 'too-big'
}

export type Held = { path: string; reason: HeldReason };

const ENV_FILE = /(^|\/)\.env(\.[^/]+)?$/;
const ENV_EXAMPLE = /\.(example|sample|template|dist)$/;
const KEY_FILE = /(^|\/)(id_rsa|id_ed25519|id_ecdsa)$|\.(pem|key|p12|pfx)$/;
const SCAN_BYTES = 200_000;

const SECRET_CONTENT: RegExp[] = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{36,}/, /\bAKIA[0-9A-Z]{16}\b/, /\bsk_live_[A-Za-z0-9]{20,}/, /\bfeega_[A-Za-z0-9]{24,}/];

export const SECRET_CONTENT_ERE = [
  '-----BEGIN [A-Z ]*PRIVATE KEY-----',
  '(^|[^A-Za-z0-9])gh[pousr]_[A-Za-z0-9]{36,}',
  '(^|[^A-Za-z0-9])AKIA[0-9A-Z]{16}($|[^A-Za-z0-9])',
  '(^|[^A-Za-z0-9])sk_live_[A-Za-z0-9]{20,}',
  '(^|[^A-Za-z0-9])feega_[A-Za-z0-9]{24,}'
].join('|');

export function reasonOfName(path: string): HeldReason | null {
  if (ENV_FILE.test(path) && !ENV_EXAMPLE.test(path)) {
    return HeldReason.EnvFile;
  }

  return KEY_FILE.test(path) ? HeldReason.KeyFile : null;
}

function reasonOf(change: Change): HeldReason | null {
  if ('deleted' in change) {
    return null;
  }

  const byName = reasonOfName(change.path);
  if (byName) {
    return byName;
  }

  const text = Buffer.from(change.base64.slice(0, Math.ceil((SCAN_BYTES * 4) / 3)), 'base64').toString('latin1');

  return SECRET_CONTENT.some((pattern) => pattern.test(text)) ? HeldReason.Content : null;
}

export function holdBack<C extends Change>(changes: C[]): { sent: C[]; held: Held[] } {
  const sent: C[] = [];
  const held: Held[] = [];

  for (const change of changes) {
    const reason = reasonOf(change);
    if (reason) {
      held.push({ path: change.path, reason });
      continue;
    }
    sent.push(change);
  }

  return { sent, held };
}
