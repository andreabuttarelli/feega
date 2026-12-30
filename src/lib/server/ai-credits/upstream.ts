import { FEEGA_MODELS, modelOf, type FeegaModel } from '$lib/ai-models';
import { gatewayIdOf } from './model-prices';

export enum UpstreamKind {
  Gateway = 'gateway',
  Anthropic = 'anthropic'
}

export enum Scope {
  Messages = 'messages',
  Count = 'count',
  Chat = 'chat'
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

const HTTP_FORBIDDEN = 403;

const NO_FUNDS_TEXT = /free tier users do not have access|insufficient (funds|credits)|out of credits|credit balance|add credits/i;

const makerOf = (gatewayId: string): string => gatewayId.split('/')[0];

type Hosting = Pick<FeegaModel, 'hosts' | 'zeroRetention' | 'free'>;

const routeOf = (gatewayId: string): Hosting =>
  FEEGA_MODELS.find((model) => model.gateway === gatewayId) ?? { hosts: [makerOf(gatewayId)], zeroRetention: false };

const pinnedTo = (gatewayId: string) => {
  const { hosts, zeroRetention, free } = routeOf(gatewayId);

  return { gateway: { only: hosts, sort: 'cost', ...(zeroRetention && { zeroDataRetention: true }), ...(!free && { disallowPromptTraining: true }) } };
};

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
    body: ({ providerOptions: _options, models: _fallbacks, service_tier: _tier, speed: _speed, ...body }, scope) => {
      const model = gatewayIdOf(String(body.model)) ?? String(body.model);

      return {
        ...body,
        model,
        ...(scope === Scope.Messages && { providerOptions: pinnedTo(model) }),
        ...(scope === Scope.Chat && { providerOptions: pinnedTo(model), ...(body.stream === true && { stream_options: { include_usage: true } }) })
      };
    },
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

export async function isOutOfFunds(kind: UpstreamKind, reply: Response, model: string): Promise<boolean> {
  if (reply.status === HTTP_TOO_MANY && modelOf(model)?.free) {
    return false;
  }
  if (UPSTREAMS[kind].outOfFunds.has(reply.status)) {
    return true;
  }
  if (kind !== UpstreamKind.Gateway || reply.status !== HTTP_FORBIDDEN) {
    return false;
  }

  return NO_FUNDS_TEXT.test(await reply.clone().text().catch(() => ''));
}
