import { CHARS_PER_INPUT_TOKEN, LIMITS, MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS } from './abuse-policy';
import { Reserve, type Ledger } from './ledger';
import type { HoldMeta } from './usage-by-person';
import { creditsOfMillicredits, millicreditsAt, millicreditsOfCost, priceOf, type ModelPrice, type TokenUsage } from './model-prices';
import { Wire, metered, type Metered } from './usage-meter';
import { Scope, UPSTREAMS, UpstreamKind, isOutOfFunds, rewritten, type Upstream } from './upstream';

export type ProxyDeps = {
  ledger: Omit<Ledger, 'balance' | 'closeStale' | 'grantCheckout'>;
  send: typeof fetch;
  upstream: Upstream;
  alert: (why: string) => Promise<void>;
  newId: () => string;
  buyUrl: string;
  user: string | null;
  projectId?: string | null;
  tagHold?: (requestId: string, meta: HoldMeta) => Promise<void>;
  wait: (ms: number) => Promise<unknown>;
  full: () => Promise<boolean>;
  catalogue: (model: string) => Promise<ModelPrice | undefined>;
};

enum Failure {
  InvalidRequest = 'invalid_request_error',
  InsufficientCredits = 'insufficient_credits',
  TrialMachineOnly = 'trial_credits_machine_only',
  RateLimit = 'rate_limit_error',
  Unavailable = 'api_error'
}

const HTTP_BAD_REQUEST = 400;
const HTTP_PAYMENT_REQUIRED = 402;
const HTTP_TOO_MANY = 429;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;
const DEFAULT_API_VERSION = '2023-06-01';
const MESSAGES_PATH = '/v1/messages';
const COUNT_PATH = '/v1/messages/count_tokens';
const CHAT_PATH = '/v1/chat/completions';
const FORWARDED = ['anthropic-version', 'anthropic-beta', 'content-type'];
const SETTLE_BACKOFF_MS = [0, 200, 1000];
const RETRY_AFTER_SECONDS: Partial<Record<Reserve, number>> = { [Reserve.OrgMinute]: 60, [Reserve.UserMinute]: 60, [Reserve.OrgDay]: 3600, [Reserve.UserDay]: 3600 };

type Body = { model?: string; max_tokens?: number; max_completion_tokens?: number; tools?: unknown; web_search_options?: unknown };

const failure = (status: number, type: Failure, message: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Response =>
  Response.json({ type: 'error', error: { type, message, ...extra } }, { status, headers });

const headersFor = (request: Request, upstream: Upstream): Headers => {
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
  Object.entries(UPSTREAMS[upstream.kind].headers(upstream.key)).forEach(([name, value]) => headers.set(name, value));

  return headers;
};

const bodyOf = (raw: string): Body | null => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

const CLOUD_FULL = 'Cloud is full for today.';

const AI_FULL = "Feega's AI is full for today.";

const unavailable = (message = 'Feega models are not available right now.') => failure(HTTP_UNAVAILABLE, Failure.Unavailable, message);

const unsold = (model: string) => failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, `Feega credits do not cover the model ${model}.`);

const IMAGE_INPUT_TOKENS = 4000;

type MessageBlock = { type?: unknown; source?: { type?: unknown; media_type?: unknown; data?: unknown } };
type BuiltPicture = MessageBlock & { source: { type: 'base64'; media_type: string; data: string } };

const isBuiltPicture = (block: MessageBlock): block is BuiltPicture => {
  const source = block.source;
  if (block.type !== 'image' || !source) {
    return false;
  }

  return source.type === 'base64' && typeof source.media_type === 'string' && typeof source.data === 'string';
};

const inputTokensOf = (raw: string): number => {
  try {
    const parsed = JSON.parse(raw) as { messages?: { content?: unknown }[] };
    const blocks = (parsed.messages ?? []).flatMap((message) => (Array.isArray(message.content) ? (message.content as MessageBlock[]) : []));
    const pictures = blocks.filter(isBuiltPicture);
    const chars = pictures.reduce((total, block) => total - block.source.data.length, raw.length);

    return Math.ceil(chars / CHARS_PER_INPUT_TOKEN) + pictures.length * IMAGE_INPUT_TOKENS;
  } catch {
    return Math.ceil(raw.length / CHARS_PER_INPUT_TOKEN);
  }
};

const worstCaseCredits = (price: ModelPrice, raw: string, maxTokens: number): number => {
  const input = Math.min(MAX_INPUT_TOKENS, inputTokensOf(raw));
  const usage: TokenUsage = { input, output: maxTokens, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };

  return Math.max(1, creditsOfMillicredits(millicreditsAt(price, usage)));
};

const refusal = (outcome: Reserve, deps: ProxyDeps): Response => {
  if (outcome === Reserve.TrialOnly) {
    return failure(HTTP_PAYMENT_REQUIRED, Failure.TrialMachineOnly, `Trial credits run cloud machines, not Feega AI. Use your own agent, or start the plan at ${deps.buyUrl}`, { buy_url: deps.buyUrl });
  }

  const retryAfter = RETRY_AFTER_SECONDS[outcome];
  if (retryAfter) {
    return failure(HTTP_TOO_MANY, Failure.RateLimit, 'Too many Feega requests. Try again shortly.', {}, { 'retry-after': String(retryAfter) });
  }

  return failure(HTTP_PAYMENT_REQUIRED, Failure.InsufficientCredits, `Out of Feega credits. See the monthly plans at ${deps.buyUrl}`, { buy_url: deps.buyUrl });
};

type Route = {
  path: string;
  scope: Scope;
  metering: Wire;
  maxTokens: (body: Body) => number | undefined;
  price: (deps: ProxyDeps, model: string) => Promise<ModelPrice | undefined>;
  settledPrice: (model: string) => ModelPrice | undefined;
  unmetered: (body: Body) => boolean;
};

const AGENT_TOOL = 'function';

const searchesUpstream = ({ tools = [], web_search_options }: Body): boolean =>
  web_search_options !== undefined || !Array.isArray(tools) || tools.some((tool) => tool?.type !== AGENT_TOOL);

const NEVER = () => false;

const ROUTES: Record<Wire, Route> = {
  [Wire.Anthropic]: { path: MESSAGES_PATH, scope: Scope.Messages, metering: Wire.Anthropic, maxTokens: (body) => body.max_tokens, price: async (_deps, model) => priceOf(model), settledPrice: priceOf, unmetered: NEVER },
  [Wire.OpenAI]: { path: CHAT_PATH, scope: Scope.Chat, metering: Wire.OpenAI, maxTokens: (body) => body.max_completion_tokens ?? body.max_tokens ?? MAX_OUTPUT_TOKENS, price: (deps, model) => deps.catalogue(model), settledPrice: () => undefined, unmetered: searchesUpstream }
};

export const forwardMessages = (request: Request, orgId: string, deps: ProxyDeps): Promise<Response> => forward(request, orgId, deps, ROUTES[Wire.Anthropic]);

export const forwardChat = (request: Request, orgId: string, deps: ProxyDeps): Promise<Response> => forward(request, orgId, deps, ROUTES[Wire.OpenAI]);

async function forward(request: Request, orgId: string, deps: ProxyDeps, route: Route): Promise<Response> {
  const raw = await request.text();
  const body = bodyOf(raw);
  if (!body?.model) {
    return failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, 'Send a JSON body with a model.');
  }

  if (route.unmetered(body)) {
    return failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, 'Feega credits only run tools that the agent runs itself.');
  }

  const price = await route.price(deps, body.model);
  if (!price) {
    return unsold(body.model);
  }
  const maxTokens = route.maxTokens(body);
  if (!Number.isInteger(maxTokens) || (maxTokens as number) < 1 || (maxTokens as number) > MAX_OUTPUT_TOKENS) {
    return failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, `Send max_tokens between 1 and ${MAX_OUTPUT_TOKENS}.`);
  }
  if (!deps.upstream.key || (route.metering === Wire.OpenAI && deps.upstream.kind !== UpstreamKind.Gateway)) {
    return unavailable();
  }

  if (await deps.full()) {
    return unavailable(CLOUD_FULL);
  }

  const requestId = deps.newId();
  const outcome = await deps.ledger.reserve({ orgId, userId: deps.user, requestId, model: body.model, credits: worstCaseCredits(price, raw, maxTokens as number), limits: LIMITS });
  if (outcome !== Reserve.Ok) {
    return refusal(outcome, deps);
  }
  if (deps.projectId && deps.tagHold) {
    void deps.tagHold(requestId, { projectId: deps.projectId }).catch((error) => console.error('[ai-credits] tag hold failed', requestId, error));
  }

  const marked = deps.ledger.markForwarded(requestId).catch((error) => console.error('[ai-credits] mark forwarded failed', requestId, error));
  const reply = await send(deps, route.path, request, raw, route.scope).catch(() => null);
  await marked;
  if (!reply || request.signal.aborted) {
    await reply?.body?.cancel().catch(() => undefined);
    await release(deps, requestId);

    return failure(HTTP_BAD_GATEWAY, Failure.Unavailable, 'Could not reach the model provider.');
  }
  if (!reply.ok) {
    await release(deps, requestId);

    return (await isOutOfFunds(deps.upstream.kind, reply, body.model)) ? await outOfFunds(deps, reply.status) : reply;
  }

  const worth = (seen: Metered) => (seen.costUsd ? millicreditsOfCost(seen.costUsd) : millicreditsAt(route.settledPrice(seen.model) ?? price, seen.usage));

  let recorded = -PROGRESS_STEP_MILLICREDITS;

  return metered(
    reply,
    {
      progress: (seen) => {
        const now = worth(seen);
        if (now - recorded < PROGRESS_STEP_MILLICREDITS) {
          return;
        }

        recorded = now;
        void deps.ledger.progress(requestId, now).catch((error) => console.error('[ai-credits] progress failed', requestId, error));
      },
      done: (seen) => settle(deps, requestId, worth(seen)),
      cut: (seen) => (seen ? settle(deps, requestId, worth(seen)) : release(deps, requestId))
    },
    route.metering
  );
}

export async function forwardCountTokens(request: Request, deps: ProxyDeps): Promise<Response> {
  const raw = await request.text();
  const body = bodyOf(raw);
  if (!body?.model) {
    return failure(HTTP_BAD_REQUEST, Failure.InvalidRequest, 'Send a JSON body with a model.');
  }
  if (!priceOf(body.model)) {
    return unsold(body.model);
  }
  if (!deps.upstream.key) {
    return unavailable();
  }

  const reply = await send(deps, COUNT_PATH, request, raw, Scope.Count).catch(() => null);

  return reply ?? failure(HTTP_BAD_GATEWAY, Failure.Unavailable, 'Could not reach the model provider.');
}

const send = (deps: ProxyDeps, path: string, request: Request, raw: string, scope: Scope): Promise<Response> =>
  deps.send(`${deps.upstream.url}${path}`, { method: 'POST', headers: headersFor(request, deps.upstream), body: rewritten(deps.upstream.kind, raw, scope), signal: request.signal });

async function outOfFunds(deps: ProxyDeps, status: number): Promise<Response> {
  await deps.alert(`The AI gateway answered ${status}.`).catch((error) => console.error('[ai-credits] owner alert failed', error));

  return unavailable(AI_FULL);
}

async function release(deps: ProxyDeps, requestId: string): Promise<void> {
  try {
    await deps.ledger.release(requestId);
  } catch (error) {
    console.error('[ai-credits] release failed', requestId, error);
  }
}

const PROGRESS_STEP_MILLICREDITS = 1000;

async function settle(deps: ProxyDeps, requestId: string, millicredits: number): Promise<void> {
  let last: unknown;
  for (const delay of SETTLE_BACKOFF_MS) {
    await deps.wait(delay);
    try {
      await deps.ledger.settle(requestId, millicredits);

      return;
    } catch (error) {
      last = error;
    }
  }

  console.error('[ai-credits] settle failed, left for the hourly reconcile', requestId, last);
}
