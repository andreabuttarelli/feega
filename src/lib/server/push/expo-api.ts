import type { ExpoMessage, ExpoPort, Ticket } from './push-owner';

export type Fetch = (url: string | URL, init?: RequestInit) => Promise<Response>;

export type Receipt = { gone: boolean };

export interface ReceiptPort {
  receipts(ids: string[]): Promise<Record<string, Receipt>>;
}

export type ExpoApiDeps = { fetcher: Fetch; sleep: (ms: number) => Promise<unknown>; base: string; accessToken?: string };

export const EXPO_BASE = 'https://exp.host/--/api/v2/push';
export const EXPO_BATCH = 100;

const MAX_ATTEMPTS = 4;
const FIRST_WAIT_MS = 1000;
const TOO_MANY = 429;
const SERVER_ERROR = 500;
const GONE = 'DeviceNotRegistered';

enum AttemptKind {
  Done = 'done',
  Retry = 'retry',
  Refused = 'refused'
}

type Attempt = { kind: AttemptKind.Done; data: unknown } | { kind: AttemptKind.Retry } | { kind: AttemptKind.Refused };

type RawTicket = { status?: string; id?: string; details?: { error?: string } };

const retryable = (status: number): boolean => status === TOO_MANY || status >= SERVER_ERROR;

const chunks = <T>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

const ticketOf = (raw: RawTicket | undefined): Ticket => (raw?.status === 'ok' && raw.id ? { id: raw.id, gone: false } : { id: null, gone: raw?.details?.error === GONE });

export function expoApi({ fetcher, sleep, base, accessToken }: ExpoApiDeps): ExpoPort & ReceiptPort {
  const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'application/json', ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) };

  async function once(path: string, body: unknown): Promise<Attempt> {
    const response = await fetcher(`${base}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) }).catch(() => null);
    if (!response || retryable(response.status)) {
      return { kind: AttemptKind.Retry };
    }

    return response.ok ? { kind: AttemptKind.Done, data: ((await response.json().catch(() => null)) as { data?: unknown } | null)?.data ?? null } : { kind: AttemptKind.Refused };
  }

  async function post(path: string, body: unknown): Promise<unknown | null> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const result = await once(path, body);
      if (result.kind === AttemptKind.Done) {
        return result.data;
      }
      if (result.kind === AttemptKind.Refused) {
        return null;
      }
      if (attempt < MAX_ATTEMPTS - 1) {
        await sleep(FIRST_WAIT_MS * 2 ** attempt);
      }
    }

    return null;
  }

  return {
    async send(messages: ExpoMessage[]) {
      const tickets: Ticket[] = [];
      for (const batch of chunks(messages, EXPO_BATCH)) {
        const data = (await post('send', batch)) as RawTicket[] | null;
        tickets.push(...batch.map((_, index) => ticketOf(data?.[index])));
      }

      return tickets;
    },

    async receipts(ids: string[]) {
      const found: Record<string, Receipt> = {};
      for (const batch of chunks(ids, EXPO_BATCH)) {
        const data = (await post('getReceipts', { ids: batch })) as Record<string, RawTicket> | null;
        for (const [id, raw] of Object.entries(data ?? {})) {
          found[id] = { gone: raw.details?.error === GONE };
        }
      }

      return found;
    }
  };
}
