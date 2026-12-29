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
    expect(Object.keys(config.provider.feega.models)).toEqual(['openai/gpt-6.3-astra', 'openai/gpt-6.2-sol', 'openai/gpt-6-luna', 'google/gemini-4-neon', 'google/gemini-helium', 'deepseek/deepseek-v4.1-flash-1214', 'zai/glm-5.4', 'zai/glm-5.3-flash']);
  });

  it('reads nothing from the project and fetches nothing from the internet but the provider package', () => {
    expect(env.OPENCODE_DISABLE_PROJECT_CONFIG).toBe('1');
    expect(env.OPENCODE_DISABLE_AUTOUPDATE).toBe('1');
    expect(env.OPENCODE_DISABLE_MODELS_FETCH).toBe('1');
    expect(config.autoupdate).toBe(false);
  });

  it('says every model takes pictures, so an attached image reaches it', () => {
    expect(Object.values(config.provider.feega.models).every((model) => (model as { attachment?: boolean }).attachment === true && (model as { modalities: { input: string[] } }).modalities.input.includes('image'))).toBe(true);
  });

  it('says how much each model holds, so a long chat is compacted, within what the proxy answers', () => {
    expect(Object.values(config.provider.feega.models).map((model) => (model as { limit: object }).limit)).toEqual(Array(8).fill({ context: 1_000_000, output: 64_000 }));
  });

  it('starts on the model picked', () => {
    expect(config.model).toBe('feega/openai/gpt-6.2-sol');
  });

  it('asks for every tool, so our own policy decides', () => {
    expect(config.permission).toBe('ask');
  });
});
