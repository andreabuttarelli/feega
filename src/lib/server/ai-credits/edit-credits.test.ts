import { describe, expect, it } from 'vitest';
import { editCredits } from './edit-credits';
import type { ModelPrice } from './model-prices';

const CHEAP: ModelPrice = { models: ['x'], gateway: 'x', input: 1, write5m: 1, write1h: 1, read: 1, output: 4 };

describe('what a typical edit costs per model', () => {
  it('prices Claude from the table and the other makers from the gateway catalogue', async () => {
    const asked: string[] = [];
    const edits = await editCredits(async (model) => (asked.push(model), CHEAP));

    expect(Object.keys(edits)).toEqual(['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'openai/gpt-6.3-astra', 'openai/gpt-6.2-sol', 'openai/gpt-6-luna', 'google/gemini-4-neon', 'google/gemini-helium', 'deepseek/deepseek-v4.1-flash-1214', 'zai/glm-5.4', 'zai/glm-5.3-flash', 'nvidia/nemotron-3.5-lightning-free', 'recursive/flint-v1.1', 'reflection/beam-contributor', 'stealth/glyph-cluster']);
    expect(asked).toEqual(['openai/gpt-6.3-astra', 'openai/gpt-6.2-sol', 'openai/gpt-6-luna', 'google/gemini-4-neon', 'google/gemini-helium', 'deepseek/deepseek-v4.1-flash-1214', 'zai/glm-5.4', 'zai/glm-5.3-flash', 'nvidia/nemotron-3.5-lightning-free', 'recursive/flint-v1.1', 'reflection/beam-contributor', 'stealth/glyph-cluster']);
    expect(edits['openai/gpt-6.2-sol']).toBe(5);
  });

  it('leaves out a model the catalogue does not price', async () => {
    const edits = await editCredits(async (model) => (model === 'google/gemini-4-neon' ? undefined : CHEAP));

    expect('google/gemini-4-neon' in edits).toBe(false);
    expect('google/gemini-helium' in edits).toBe(true);
  });
});
