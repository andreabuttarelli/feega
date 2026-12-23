import { env } from '$env/dynamic/private';
import { appOrigin } from '$lib/server/app-url';
import { BILLING_PATH } from '$lib/billing-path';
import { KEY_VAR, aiOffered } from './abuse-policy';
import { Standing } from '$lib/server/spend/global-cap';
import { globalGate } from '$lib/server/spend/global-gate-db';
import { creditLedger } from './ledger-db';
import type { ProxyDeps } from './messages-proxy';

const DEFAULT_UPSTREAM = 'https://api.anthropic.com';
const HTTP_NOT_FOUND = 404;

export const offered = (): boolean => aiOffered(env);

export const notOffered = (): Response => Response.json({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } }, { status: HTTP_NOT_FOUND });

export const proxyDeps = (url: URL, user: string | null): ProxyDeps => ({
  ledger: creditLedger(),
  send: fetch,
  upstream: { url: env.FEEGA_AI_UPSTREAM_URL || DEFAULT_UPSTREAM, key: env[KEY_VAR] ?? '' },
  newId: () => crypto.randomUUID(),
  buyUrl: `${appOrigin(url)}${BILLING_PATH}`,
  user,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  full: async () => (await globalGate().read()).standing === Standing.Full
});
