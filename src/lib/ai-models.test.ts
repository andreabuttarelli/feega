import { describe, expect, it } from 'vitest';
import { Agent, CLOUD_START_MODEL, FEEGA_MODELS, agentOf, modelOf, startingModelOf, typicalEdit } from './ai-models';

describe('the Feega model table', () => {
  it('has Claude on Claude Code and everything else on OpenCode', () => {
    expect(FEEGA_MODELS.filter((m) => m.maker === 'Anthropic').every((m) => m.agent === Agent.ClaudeCode)).toBe(true);
    expect(FEEGA_MODELS.filter((m) => m.maker !== 'Anthropic').every((m) => m.agent === Agent.OpenCode)).toBe(true);
  });

  it('is the catalogue, in the order offered', () => {
    expect(FEEGA_MODELS.map((m) => [m.id, m.label, m.maker])).toEqual([
      ['claude-opus-5-6', 'Claude Opus 5.6', 'Anthropic'],
      ['claude-sonnet-5-6', 'Claude Sonnet 5.6', 'Anthropic'],
      ['claude-haiku-5-5', 'Claude Haiku 5.5', 'Anthropic'],
      ['openai/gpt-6.3-astra', 'GPT-6.3 Astra', 'OpenAI'],
      ['openai/gpt-6.2-sol', 'GPT-6.2 Sol', 'OpenAI'],
      ['openai/gpt-6-luna', 'GPT-6 Luna', 'OpenAI'],
      ['google/gemini-4-neon', 'Gemini 4 Neon', 'Google'],
      ['google/gemini-helium', 'Gemini Helium', 'Google'],
      ['deepseek/deepseek-v4.1-flash-1214', 'DeepSeek V4.1 Flash', 'DeepSeek'],
      ['zai/glm-5.4', 'GLM 5.4', 'Z.ai'],
      ['zai/glm-5.3-flash', 'GLM 5.3 Flash', 'Z.ai'],
      ['nvidia/nemotron-3.5-lightning-free', 'Nemotron 3.5 Lightning', 'Free'],
      ['recursive/flint-v1.1', 'Flint v1.1', 'Free'],
      ['reflection/beam-contributor', 'Beam 1.0 Contributor', 'Free'],
      ['stealth/glyph-cluster', 'Glyph Cluster', 'Free']
    ]);
  });

  it('names every model by a gateway id and has no id twice', () => {
    expect(new Set(FEEGA_MODELS.map((m) => m.id)).size).toBe(FEEGA_MODELS.length);
    expect(FEEGA_MODELS.every((m) => /^[a-z]+\/[a-z0-9.-]+$/.test(m.gateway))).toBe(true);
  });

  it('finds a model and its agent by id', () => {
    expect(modelOf('openai/gpt-6.2-sol')?.label).toBeDefined();
    expect(agentOf('google/gemini-helium')).toBe(Agent.OpenCode);
    expect(agentOf('claude-sonnet-5-6')).toBe(Agent.ClaudeCode);
    expect(agentOf('unknown')).toBeUndefined();
  });

  it('keeps nothing at the provider for every paid model but Opus', () => {
    expect(FEEGA_MODELS.filter((m) => !m.zeroRetention && !m.free).map((m) => m.id)).toEqual(['claude-opus-5-6']);
  });

  it('never says a free model keeps nothing', () => {
    expect(FEEGA_MODELS.filter((m) => m.free && m.zeroRetention)).toEqual([]);
  });

  it('serves each model only from the hosts allowed, never a Chinese first party', () => {
    expect(Object.fromEntries(FEEGA_MODELS.map((m) => [m.id, m.hosts]))).toEqual({
      'claude-opus-5-6': ['anthropic'],
      'claude-sonnet-5-6': ['anthropic'],
      'claude-haiku-5-5': ['anthropic'],
      'openai/gpt-6.3-astra': ['openai'],
      'openai/gpt-6.2-sol': ['openai'],
      'openai/gpt-6-luna': ['openai'],
      'google/gemini-4-neon': ['vertex'],
      'google/gemini-helium': ['vertex'],
      'deepseek/deepseek-v4.1-flash-1214': ['baseten', 'modal', 'fireworks'],
      'zai/glm-5.4': ['baseten', 'mistral'],
      'zai/glm-5.3-flash': ['baseten', 'digitalocean', 'nebius'],
      'nvidia/nemotron-3.5-lightning-free': ['nvidia'],
      'recursive/flint-v1.1': ['recursive'],
      'reflection/beam-contributor': ['reflection'],
      'stealth/glyph-cluster': ['stealth']
    });
  });

  it('takes a saved Gemini 3.8 Flash for Gemini Helium', () => {
    expect(modelOf('google/gemini-3.8-flash')?.id).toBe('google/gemini-helium');
  });

  it('starts a Cloud chat on DeepSeek when it is sold, and on nothing else otherwise', () => {
    expect(CLOUD_START_MODEL).toBe('deepseek/deepseek-v4.1-flash-1214');
    expect(startingModelOf({ cloud: true, sold: { [CLOUD_START_MODEL]: 1 } })).toBe(CLOUD_START_MODEL);
    expect(startingModelOf({ cloud: true, sold: { 'claude-sonnet-5-6': 9 } })).toBeNull();
    expect(startingModelOf({ cloud: false, sold: { [CLOUD_START_MODEL]: 1 } })).toBeNull();
  });

  it('states the typical edit it prices', () => {
    expect(typicalEdit.inputTokens).toBeGreaterThan(typicalEdit.outputTokens);
  });
});
