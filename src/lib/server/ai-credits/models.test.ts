import { describe, expect, it } from 'vitest';
import { DEFAULT_MODEL, MODELS, modelOf, fallbackOf, Runtime } from './models';

describe('model table', () => {
  it('has one default and it is listed', () => {
    expect(MODELS.filter((model) => model.id === DEFAULT_MODEL)).toHaveLength(1);
  });

  it('routes anthropic models to the Claude agent and everything else to OpenCode', () => {
    for (const model of MODELS) {
      const expected = model.id.startsWith('anthropic/') ? Runtime.ClaudeAgent : Runtime.OpenCode;

      expect(model.runtime, model.id).toBe(expected);
    }
  });

  it('looks a model up by id and returns undefined for a retired one', () => {
    expect(modelOf(DEFAULT_MODEL)?.id).toBe(DEFAULT_MODEL);
    expect(modelOf('anthropic/retired')).toBeUndefined();
  });

  it('falls back to the next entry, wrapping at the end, and never to itself', () => {
    const [first, second] = MODELS;
    const last = MODELS[MODELS.length - 1];

    expect(fallbackOf(first.id)?.id).toBe(second.id);
    expect(fallbackOf(last.id)?.id).toBe(first.id);
  });

  it('falls back to the default when the id is not in the table', () => {
    expect(fallbackOf('gone/model')?.id).toBe(DEFAULT_MODEL);
  });
});
