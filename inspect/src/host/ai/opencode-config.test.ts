import { describe, expect, it } from 'vitest';
import { modelOf } from '../../../../src/lib/ai-models';
import { openCodeEnv } from './opencode-config';

const LEASE = { url: 'http://127.0.0.1:4321', secret: 'lease-secret' };

describe('OpenCode behind the Feega relay', () => {
  const env = openCodeEnv(LEASE, modelOf('openai/gpt-6.2-sol')!);
  const config = JSON.parse(env.OPENCODE_CONFIG_CONTENT);

  it('has one provider, Feega, speaking chat completions to the relay with the lease secret', () => {
    expect(Object.keys(config.provider)).toEqual(['feega']);
    expect(config.provider.feega.npm).toBe('@ai-sdk/openai-compatible');
    expect(config.provider.feega.options).toEqual({ baseURL: `${LEASE.url}/v1`, apiKey: LEASE.secret });
  });

  it('lists only the models of other makers, under their gateway ids', () => {
    expect(Object.keys(config.provider.feega.models)).toEqual(['openai/gpt-6.3-astra', 'openai/gpt-6.2-sol', 'openai/gpt-6-luna', 'google/gemini-4-neon', 'google/gemini-helium', 'deepseek/deepseek-v4.1-flash-1214', 'zai/glm-5.4', 'zai/glm-5.3-flash', 'nvidia/nemotron-3.5-lightning-free', 'recursive/flint-v1.1', 'reflection/beam-contributor', 'stealth/glyph-cluster']);
  });

  it('reads nothing from the project and fetches nothing from the internet but the provider package', () => {
    expect(env.OPENCODE_DISABLE_PROJECT_CONFIG).toBe('1');
    expect(env.OPENCODE_DISABLE_AUTOUPDATE).toBe('1');
    expect(env.OPENCODE_DISABLE_MODELS_FETCH).toBe('1');
    expect(config.autoupdate).toBe(false);
  });

  it('says every paid model takes pictures and a free one only text', () => {
    const takesPictures = Object.entries(config.provider.feega.models).filter(([, model]) => (model as { attachment?: boolean }).attachment === true && (model as { modalities: { input: string[] } }).modalities.input.includes('image'));

    expect(takesPictures.map(([id]) => id)).toEqual(Object.keys(config.provider.feega.models).filter((id) => !modelOf(id)!.free));
  });

  it('says how much each model holds, so a long chat is compacted, within what the proxy answers', () => {
    expect(Object.values(config.provider.feega.models).map((model) => (model as { limit: object }).limit)).toEqual([...Array(8).fill(1_000_000), 1_000_000, 262_144, 1_048_576, 256_000].map((context) => ({ context, output: 64_000 })));
  });

  it('starts on the model picked', () => {
    expect(config.model).toBe('feega/openai/gpt-6.2-sol');
  });

  it('asks for every tool, so our own policy decides', () => {
    expect(config.permission).toBe('ask');
  });
});
