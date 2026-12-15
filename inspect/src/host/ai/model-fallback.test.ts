import { describe, expect, it } from 'vitest';
import { ConfigCategory } from './agent-session';
import { modelFallback } from './model-fallback';

const models = { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'gpt-5.6-sol', values: [{ id: 'gpt-5.6-sol', name: '5.6 Sol' }, { id: 'gpt-6-luna', name: '6 Luna' }, { id: 'gpt-5.6-luna', name: '5.6 Luna' }] } as never;
const REJECTED = "The 'gpt-5.6-sol' model is not supported when using Codex with a ChatGPT account.";

describe('modelFallback', () => {
  it('picks the next model when the account cannot use the current one', () => {
    expect(modelFallback([models], REJECTED, [])).toEqual({ id: 'model', value: 'gpt-6-luna', name: '6 Luna' });
  });

  it('skips models already rejected', () => {
    expect(modelFallback([models], REJECTED, ['gpt-6-luna'])?.value).toBe('gpt-5.6-luna');
  });

  it('does nothing for an ordinary answer', () => {
    expect(modelFallback([models], 'Done, the title is shorter now.', [])).toBeNull();
  });

  it('does nothing when every model was tried', () => {
    expect(modelFallback([models], REJECTED, ['gpt-6-luna', 'gpt-5.6-luna'])).toBeNull();
  });
});
