import { describe, expect, it } from 'vitest';
import { Agent, FEEGA_MODELS, agentOf, modelOf, typicalEdit } from './ai-models';

describe('the Feega model table', () => {
  it('has Claude on Claude Code and everything else on OpenCode', () => {
    expect(FEEGA_MODELS.filter((m) => m.maker === 'Anthropic').every((m) => m.agent === Agent.ClaudeCode)).toBe(true);
    expect(FEEGA_MODELS.filter((m) => m.maker !== 'Anthropic').every((m) => m.agent === Agent.OpenCode)).toBe(true);
  });

  it('is short: 3 Claude, 2 GPT, 2 Gemini', () => {
    expect(FEEGA_MODELS.map((m) => m.maker)).toEqual(['Anthropic', 'Anthropic', 'Anthropic', 'OpenAI', 'OpenAI', 'Google', 'Google']);
  });

  it('names every model by a gateway id and has no id twice', () => {
    expect(new Set(FEEGA_MODELS.map((m) => m.id)).size).toBe(FEEGA_MODELS.length);
    expect(FEEGA_MODELS.every((m) => /^[a-z]+\/[a-z0-9.-]+$/.test(m.gateway))).toBe(true);
  });

  it('finds a model and its agent by id', () => {
    expect(modelOf('openai/gpt-6.2-sol')?.label).toBeDefined();
    expect(agentOf('google/gemini-3.8-flash')).toBe(Agent.OpenCode);
    expect(agentOf('claude-sonnet-5-6')).toBe(Agent.ClaudeCode);
    expect(agentOf('unknown')).toBeUndefined();
  });

  it('states the typical edit it prices', () => {
    expect(typicalEdit.inputTokens).toBeGreaterThan(typicalEdit.outputTokens);
  });
});
