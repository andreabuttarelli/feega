import { describe, expect, it } from 'vitest';
import { ConfigCategory, type ConfigView } from '../host/ai/agent-session';
import { configsAfterEvent, configsAfterSwitch } from './agent-configs';

const model = (name: string): ConfigView => ({ id: 'model', name: 'model', category: ConfigCategory.Model, current: name, values: [{ id: name, name, description: '' }] });

describe('the model list while the provider changes', () => {
  it('forgets the old provider models at once', () => {
    expect(configsAfterSwitch({ was: 'claude', now: 'codex', held: [model('opus')] })).toEqual([]);
  });

  it('keeps the list when the provider is the same', () => {
    expect(configsAfterSwitch({ was: 'claude', now: 'claude', held: [model('opus')] })).toEqual([model('opus')]);
  });

  it('throws away a late answer from the previous provider', () => {
    expect(configsAfterEvent({ shown: 'codex', from: 'claude', held: [], options: [model('opus')] })).toEqual([]);
  });

  it('takes the answer of the chosen provider', () => {
    expect(configsAfterEvent({ shown: 'codex', from: 'codex', held: [], options: [model('gpt-5')] })).toEqual([model('gpt-5')]);
  });

  it('takes an answer that names no provider', () => {
    expect(configsAfterEvent({ shown: 'codex', from: undefined, held: [], options: [model('gpt-5')] })).toEqual([model('gpt-5')]);
  });
});
