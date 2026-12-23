import { gatewayIdOf } from './model-prices';

export enum UpstreamKind {
  Gateway = 'gateway',
  Anthropic = 'anthropic'
}

export enum Scope {
  Messages = 'messages',
  Count = 'count'
}

export type Upstream = { kind: UpstreamKind; url: string; key: string };

type Env = Record<string, string | undefined>;

type Rules = {
  url: string;
  headers: (key: string) => Record<string, string>;
  body: (body: Record<string, unknown>, scope: Scope) => Record<string, unknown>;
  outOfFunds: ReadonlySet<number>;
};

const HTTP_PAYMENT_REQUIRED = 402;
const HTTP_TOO_MANY = 429;

const PINNED_GATEWAY_OPTIONS = { gateway: { only: ['anthropic'], zeroDataRetention: true, disallowPromptTraining: true } };

export const UPSTREAMS: Record<UpstreamKind, Rules> = {
  [UpstreamKind.Anthropic]: {
    url: 'https://api.anthropic.com',
    headers: (key) => ({ 'x-api-key': key }),
    body: (body) => body,
    outOfFunds: new Set()
  },
  [UpstreamKind.Gateway]: {
    url: 'https://ai-gateway.vercel.sh',
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    body: ({ providerOptions: _options, models: _fallbacks, ...body }, scope) => ({
      ...body,
      model: gatewayIdOf(String(body.model)) ?? body.model,
      ...(scope === Scope.Messages && { providerOptions: PINNED_GATEWAY_OPTIONS })
    }),
    outOfFunds: new Set([HTTP_PAYMENT_REQUIRED, HTTP_TOO_MANY])
  }
};

export function upstreamOf(env: Env, oidcToken: string | null): Upstream {
  const kind = env.FEEGA_AI_UPSTREAM_KEY ? UpstreamKind.Anthropic : UpstreamKind.Gateway;
  const key = kind === UpstreamKind.Anthropic ? env.FEEGA_AI_UPSTREAM_KEY! : env.AI_GATEWAY_API_KEY || oidcToken || '';

  return { kind, url: env.FEEGA_AI_UPSTREAM_URL || UPSTREAMS[kind].url, key };
}

export function rewritten(kind: UpstreamKind, raw: string, scope: Scope): string {
  if (kind === UpstreamKind.Anthropic) {
    return raw;
  }

  return JSON.stringify(UPSTREAMS[kind].body(JSON.parse(raw), scope));
}
