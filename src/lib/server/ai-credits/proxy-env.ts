import { env } from '$env/dynamic/private';
import { appOrigin } from '$lib/server/app-url';
import { BILLING_PATH } from '$lib/billing-path';
import { aiOffered, modelsOffered } from './abuse-policy';
import { alertOwner, AlertKind } from '$lib/server/spend/owner-alert';
import { ownerAlertPort } from '$lib/server/spend/global-gate-db';
import { upstreamOf } from './upstream';
import { Standing } from '$lib/server/spend/global-cap';
import { globalGate } from '$lib/server/spend/global-gate-db';
import { creditLedger, tagHoldFor } from './ledger-db';
import type { ProxyDeps } from './messages-proxy';
import { Agent, FEEGA_MODELS } from '$lib/ai-models';
import { priceBook } from './gateway-prices';
import { editCredits } from './edit-credits';
import { standoutBook } from './standout-models';

const OIDC_HEADER = 'x-vercel-oidc-token';
const OIDC_ENV = 'VERCEL_OIDC_TOKEN';
const HTTP_NOT_FOUND = 404;

const otherMakers = FEEGA_MODELS.filter((model) => model.agent === Agent.OpenCode);

const book = priceBook({ send: fetch, ids: otherMakers.map((model) => model.gateway), free: otherMakers.filter((model) => model.free).map((model) => model.gateway), hosts: Object.fromEntries(otherMakers.map((model) => [model.gateway, model.hosts])), now: Date.now });

const catalogue = async (model: string) => (modelsOffered(env) ? book.priceOf(model) : undefined);

export const offered = (): boolean => aiOffered(env);

export const soldEdits = async (): Promise<Record<string, number> | null> => (modelsOffered(env) ? editCredits(catalogue) : null);

const standoutModels = standoutBook({ send: fetch, models: FEEGA_MODELS, now: Date.now });

export const standouts = () => standoutModels.read();

export const notOffered = (): Response => Response.json({ type: 'error', error: { type: 'not_found_error', message: 'Feega models are not available.' } }, { status: HTTP_NOT_FOUND });

export const proxyDeps = (request: Request, url: URL, user: string | null, projectId: string | null = null): ProxyDeps => ({
  ledger: creditLedger(),
  send: fetch,
  upstream: upstreamOf(env, request.headers.get(OIDC_HEADER) || env[OIDC_ENV] || null),
  alert: (why) => alertOwner(ownerAlertPort(), AlertKind.AiUpstreamOut, why, Date.now()),
  newId: () => crypto.randomUUID(),
  buyUrl: `${appOrigin(url)}${BILLING_PATH}`,
  user,
  projectId,
  tagHold: tagHoldFor,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  full: async () => (await globalGate().read()).standing === Standing.Full,
  catalogue
});
