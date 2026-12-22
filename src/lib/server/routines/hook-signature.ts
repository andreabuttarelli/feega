import { createHmac, timingSafeEqual } from 'node:crypto';

export enum Verdict {
  Accepted = 'accepted',
  Unsigned = 'unsigned',
  Forged = 'forged',
  Stale = 'stale'
}

export enum Format {
  Feega = 'feega',
  Github = 'github'
}

export const SIGNATURE_HEADER = 'x-feega-signature';
export const TIMESTAMP_HEADER = 'x-feega-timestamp';
export const TOLERANCE_S = 300;

const GITHUB_SIGNATURE_HEADER = 'x-hub-signature-256';
const GITHUB_EVENT_HEADER = 'x-github-event';
const GITHUB_DELIVERY_HEADER = 'x-github-delivery';
const SCHEME = 'sha256=';
const MS_PER_SECOND = 1000;
const SECRET_PREFIX = 'whsec_';
const SECRET_DOMAIN = 'routine-hook:';

export type Checked = { verdict: Verdict.Accepted; format: Format; dedupe: string; event?: string } | { verdict: Exclude<Verdict, Verdict.Accepted> };

export type CheckHook = { secret: string; headers: Headers; body: string; now: number };

const hmac = (secret: string, text: string): string => createHmac('sha256', secret).update(text).digest('hex');

export const signFeega = (secret: string, timestamp: string, body: string): string => `${SCHEME}${hmac(secret, `${timestamp}.${body}`)}`;

export const secretFor = (key: string, hookId: string): string => `${SECRET_PREFIX}${createHmac('sha256', key).update(`${SECRET_DOMAIN}${hookId}`).digest('base64url')}`;

function matches(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);

  return a.length === b.length && timingSafeEqual(a, b);
}

type Reader = (input: CheckHook) => Checked | null;

const feegaHook: Reader = ({ secret, headers, body, now }) => {
  const signature = headers.get(SIGNATURE_HEADER);
  if (signature === null) {
    return null;
  }

  const stamp = headers.get(TIMESTAMP_HEADER) ?? '';
  const seconds = Number(stamp);
  if (!/^\d+$/.test(stamp) || !matches(signFeega(secret, stamp, body), signature)) {
    return { verdict: Verdict.Forged };
  }

  return Math.abs(now / MS_PER_SECOND - seconds) > TOLERANCE_S ? { verdict: Verdict.Stale } : { verdict: Verdict.Accepted, format: Format.Feega, dedupe: signature };
};

const githubHook: Reader = ({ secret, headers, body }) => {
  const signature = headers.get(GITHUB_SIGNATURE_HEADER);
  const delivery = headers.get(GITHUB_DELIVERY_HEADER);
  const event = headers.get(GITHUB_EVENT_HEADER);
  if (signature === null) {
    return null;
  }
  if (!delivery || !event) {
    return { verdict: Verdict.Unsigned };
  }

  return matches(`${SCHEME}${hmac(secret, body)}`, signature) ? { verdict: Verdict.Accepted, format: Format.Github, dedupe: delivery, event } : { verdict: Verdict.Forged };
};

const READERS: Reader[] = [feegaHook, githubHook];

export async function checkHook(input: CheckHook): Promise<Checked> {
  for (const read of READERS) {
    const checked = read(input);
    if (checked) {
      return checked;
    }
  }

  return { verdict: Verdict.Unsigned };
}
