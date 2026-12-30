import { describe, expect, it } from 'vitest';
import { UpstreamKind, Scope, rewritten, upstreamOf, UPSTREAMS } from './upstream';

const raw = (extra: object = {}) => JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 64, messages: [], ...extra });

describe('which upstream answers', () => {
  it('is Anthropic when a key is set, with its own URL', () => {
    expect(upstreamOf({ FEEGA_AI_UPSTREAM_KEY: 'sk' }, null)).toEqual({ kind: UpstreamKind.Anthropic, url: 'https://api.anthropic.com', key: 'sk' });
  });

  it('is the gateway otherwise, with the gateway key when set', () => {
    expect(upstreamOf({ AI_GATEWAY_API_KEY: 'gw' }, 'oidc-now')).toEqual({ kind: UpstreamKind.Gateway, url: 'https://ai-gateway.vercel.sh', key: 'gw' });
  });

  it('takes the token of this request on Vercel, and nothing when there is none', () => {
    expect(upstreamOf({}, 'oidc-now').key).toBe('oidc-now');
    expect(upstreamOf({}, null).key).toBe('');
  });

  it('lets the URL be replaced for either kind', () => {
    expect(upstreamOf({ FEEGA_AI_UPSTREAM_URL: 'http://fake.test' }, 't').url).toBe('http://fake.test');
  });
});

const chatOptions = (model: string) => JSON.parse(rewritten(UpstreamKind.Gateway, JSON.stringify({ model, messages: [] }), Scope.Chat)).providerOptions.gateway;

describe('what each upstream is sent', () => {
  it('Anthropic gets x-api-key and the body untouched', () => {
    expect(UPSTREAMS[UpstreamKind.Anthropic].headers('k')).toEqual({ 'x-api-key': 'k' });
    expect(rewritten(UpstreamKind.Anthropic, raw(), Scope.Messages)).toBe(raw());
  });

  it('the gateway gets a Bearer token and the gateway model id', () => {
    expect(UPSTREAMS[UpstreamKind.Gateway].headers('k')).toEqual({ authorization: 'Bearer k' });
    expect(JSON.parse(rewritten(UpstreamKind.Gateway, raw(), Scope.Count)).model).toBe('anthropic/claude-sonnet-5.6');
  });

  it('the gateway is pinned to Anthropic with no training, and ignores what the caller asked', () => {
    const sent = JSON.parse(rewritten(UpstreamKind.Gateway, raw({ providerOptions: { gateway: { order: ['bedrock'], byok: { anthropic: [{ apiKey: 'x' }] } } }, models: ['openai/gpt-5'] }), Scope.Messages));

    expect(sent.providerOptions).toEqual({ gateway: { only: ['anthropic'], sort: 'cost', zeroDataRetention: true, disallowPromptTraining: true } });
    expect(sent.models).toBeUndefined();
  });

  it('pins Google to Vertex and OpenAI to OpenAI, with zero retention', () => {
    expect(chatOptions('openai/gpt-6.2-sol')).toEqual({ only: ['openai'], sort: 'cost', zeroDataRetention: true, disallowPromptTraining: true });
    expect(chatOptions('google/gemini-4-neon')).toEqual({ only: ['vertex'], sort: 'cost', zeroDataRetention: true, disallowPromptTraining: true });
  });

  it('runs an open model on the cheapest of its allowed hosts, with zero retention and no training', () => {
    expect(chatOptions('deepseek/deepseek-v4.1-flash-1214')).toEqual({ only: ['baseten', 'modal', 'fireworks'], sort: 'cost', zeroDataRetention: true, disallowPromptTraining: true });
    expect(chatOptions('zai/glm-5.4')).toEqual({ only: ['baseten', 'mistral'], sort: 'cost', zeroDataRetention: true, disallowPromptTraining: true });
  });

  it('asks no data promise of a free model, which has none to give', () => {
    expect(chatOptions('recursive/flint-v1.1')).toEqual({ only: ['recursive'], sort: 'cost' });
  });

  it('drops a caller asking for a dearer tier of the same model', () => {
    const sent = JSON.parse(rewritten(UpstreamKind.Gateway, JSON.stringify({ model: 'openai/gpt-6.2-sol', messages: [], service_tier: 'priority', speed: 'fast' }), Scope.Chat));

    expect(sent).not.toHaveProperty('service_tier');
    expect(sent).not.toHaveProperty('speed');
  });

  it('omits zero retention for a model that has none, and never training', () => {
    expect(JSON.parse(rewritten(UpstreamKind.Gateway, raw({ model: 'claude-opus-5-6' }), Scope.Messages)).providerOptions).toEqual({ gateway: { only: ['anthropic'], sort: 'cost', disallowPromptTraining: true } });
  });

  it('pins an unknown model to its maker, without zero retention', () => {
    expect(chatOptions('mistral/some-new')).toEqual({ only: ['mistral'], sort: 'cost', disallowPromptTraining: true });
  });

  it('only a message carries the routing options', () => {
    expect(JSON.parse(rewritten(UpstreamKind.Gateway, raw(), Scope.Count)).providerOptions).toBeUndefined();
  });

  it('the gateway running out of money is a stop for the owner, Anthropic errors are passed on', () => {
    expect(UPSTREAMS[UpstreamKind.Gateway].outOfFunds).toEqual(new Set([402, 429]));
    expect(UPSTREAMS[UpstreamKind.Anthropic].outOfFunds.size).toBe(0);
  });
});
