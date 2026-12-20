import type { Ledger } from './ledger';
import { creditsFor, priceOf } from './model-prices';
import { metered, type Metered } from './usage-meter';

export type ProxyDeps = {
  ledger: Pick<Ledger, 'balance' | 'debit'>;
  send: typeof fetch;
  upstream: { url: string; key: string };
  newId: () => string;
  buyUrl: string;
};

enum Failure {
  InvalidRequest = 'invalid_request_error',
  InsufficientCredits = 'insufficient_credits',
  Unavailable = 'api_error'
}

const HTTP_BAD_REQUEST = 400;
const HTTP_PAYMENT_REQUIRED = 402;
const HTTP_UNAVAILABLE = 503;
const DEFAULT_API_VERSION = '2023-06-01';
const MESSAGES_PATH = '/v1/messages';
const FORWARDED = ['anthropic-version', 'anthropic-beta', 'content-type'];
const KEY_HEADERS = ['idempotency-key', 'x-request-id'];

const failure = (status: number, type: Failure, message: string, extra: Record<string, unknown> = {}): Response =>
  Response.json({ type: 'error', error: { type, message, ...extra } }, { status });

const requestIdOf = (request: Request, newId: () => string): string => KEY_HEADERS.map((name) => request.headers.get(name)).find(Boolean) ?? newId();

const headersFor = (request: Request, key: string): Headers => {
  const headers = new Headers();
  FORWARDED.forEach((name) => {
    const value = request.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  });
  if (!headers.has('anthropic-version')) {
    headers.set('anthropic-version', DEFAULT_API_VERSION);
  }
  headers.set('x-api-key', key);

  return headers;
};

export async function forwardMessages(request: Request, orgId: string, deps: ProxyDeps): Promise<Response> {
  const raw = await request.text();
  const body = bodyOf(raw);
  if (!body?.model) {
    return failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, 'Send a JSON body with a model.');
  }
  if (!priceOf(body.model)) {
    return failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, `Feega credits do not cover the model ${body.model}.`);
  }
  if (!deps.upstream.key) {
    return failure(HTTP_UNAVAILABLE, Failure.Unavailable, 'Feega models are not available right now.');
  }
  if ((await deps.ledger.balance(orgId)) <= 0) {
    return failure(HTTP_PAYMENT_REQUIRED, Failure.InsufficientCredits, `Out of Feega credits. Buy more at ${deps.buyUrl}`, { buy_url: deps.buyUrl });
  }

  const requestId = requestIdOf(request, deps.newId);
  const reply = await deps.send(`${deps.upstream.url}${MESSAGES_PATH}`, { method: 'POST', headers: headersFor(request, deps.upstream.key), body: raw });

  return metered(reply, (seen) => charge(deps.ledger, orgId, requestId, seen));
}

const bodyOf = (raw: string): { model?: string } | null => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

async function charge(ledger: ProxyDeps['ledger'], orgId: string, requestId: string, seen: Metered): Promise<void> {
  const credits = creditsFor(seen.model, seen.usage);
  if (!credits) {
    return;
  }

  try {
    await ledger.debit(orgId, credits, requestId);
  } catch (error) {
    console.error('[ai-credits] debit failed', orgId, requestId, error);
  }
}
