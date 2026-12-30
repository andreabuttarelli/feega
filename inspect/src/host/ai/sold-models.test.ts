import { describe, expect, it } from 'vitest';
import { FEEGA_MODELS, modelOf } from '../../../../src/lib/ai-models';
import { MAKER_LOGOS } from '../../webview/maker-logos';
import { ConfigCategory, type ConfigView } from './agent-session';
import { makerOfValue, otherMakerOf, soldConfigs, withoutModel } from './sold-models';

const claudeSession = (current = 'default'): ConfigView[] => [
  { id: 'model', name: 'Model', category: ConfigCategory.Model, current, values: [{ id: 'default', name: 'Default', description: 'Sonnet 5.6' }, { id: 'opus', name: 'Opus', description: 'Most capable' }, { id: 'haiku', name: 'Haiku', description: 'Fast' }] },
  { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'high', values: [{ id: 'high', name: 'High', description: '' }] }
];

const EDITS = { 'claude-sonnet-5-6': 9, 'claude-opus-5-6': 17, 'claude-haiku-5-5': 1, 'openai/gpt-6.3-astra': 12, 'openai/gpt-6.2-sol': 5, 'google/gemini-4-neon': 7, 'google/gemini-helium': 1, 'openai/gpt-6-luna': 1, 'deepseek/deepseek-v4.1-flash-1214': 1 };

const picker = (configs: ConfigView[]) => configs.find((config) => config.category === ConfigCategory.Model)!;

describe('the model picker when more than Claude is sold', () => {
  it('is left alone when the account is sold only Claude', () => {
    const configs = claudeSession();

    expect(soldConfigs(configs, {}, null)).toBe(configs);
  });

  it('groups by maker, in the order of the catalogue, and says what an edit costs', () => {
    const model = picker(soldConfigs(claudeSession(), EDITS, null));

    expect(model.values.map((value) => [value.group, value.id])).toEqual([
      ['Anthropic', 'default'],
      ['Anthropic', 'opus'],
      ['Anthropic', 'haiku'],
      ['OpenAI', 'openai/gpt-6.3-astra'],
      ['OpenAI', 'openai/gpt-6.2-sol'],
      ['OpenAI', 'openai/gpt-6-luna'],
      ['Google', 'google/gemini-4-neon'],
      ['Google', 'google/gemini-helium'],
      ['DeepSeek', 'deepseek/deepseek-v4.1-flash-1214']
    ]);
    expect(model.values.find((value) => value.id === 'openai/gpt-6.2-sol')?.credits).toBe(5);
    expect(model.values.find((value) => value.id === 'google/gemini-helium')?.credits).toBe(1);
    expect(model.values.find((value) => value.id === 'opus')).toMatchObject({ credits: 17, description: 'Most capable' });
    expect(model.values.slice(0, 3).map((value) => [value.name, value.description])).toEqual([
      ['Sonnet 5.6', 'Default'],
      ['Opus 5.6', 'Most capable'],
      ['Haiku 5.5', 'Fast']
    ]);
    expect(model.values.map((value) => [value.id, value.zeroRetention === true])).toEqual([
      ['default', true],
      ['opus', false],
      ['haiku', true],
      ['openai/gpt-6.3-astra', true],
      ['openai/gpt-6.2-sol', true],
      ['openai/gpt-6-luna', true],
      ['google/gemini-4-neon', true],
      ['google/gemini-helium', true],
      ['deepseek/deepseek-v4.1-flash-1214', true]
    ]);
  });

  it('groups the free models under Free, last, with no zero retention mark', () => {
    const model = picker(soldConfigs(claudeSession(), { ...EDITS, 'recursive/flint-v1.1': 0 }, null));

    expect(model.values.at(-1)).toEqual({ id: 'recursive/flint-v1.1', name: 'Flint v1.1', description: '', group: 'Free', credits: 0 });
  });

  it('marks the popular models by rank and the new ones, Claude included', () => {
    const model = picker(soldConfigs(claudeSession(), EDITS, null, { popular: ['deepseek/deepseek-v4.1-flash-1214', 'claude-opus-5-6'], fresh: ['claude-opus-5-6'] }));

    expect(model.values.flatMap(({ id, popular, fresh }) => (popular !== undefined || fresh ? [{ id, popular, fresh }] : []))).toEqual([
      { id: 'opus', popular: 1, fresh: true },
      { id: 'deepseek/deepseek-v4.1-flash-1214', popular: 0, fresh: undefined }
    ]);
  });

  it('leaves out a model that has no price', () => {
    const model = picker(soldConfigs(claudeSession(), { 'openai/gpt-6.2-sol': 5 }, null));

    expect(model.values.filter((value) => value.group !== 'Anthropic').map((value) => value.id)).toEqual(['openai/gpt-6.2-sol']);
  });

  it('keeps the other pickers and the current Claude model', () => {
    const configs = soldConfigs(claudeSession('opus'), EDITS, null);

    expect(picker(configs).current).toBe('opus');
    expect(configs.map((config) => config.id)).toEqual(['model', 'effort']);
  });

  it('shows the model of the chat as current, and Claude by its own names, when OpenCode runs the chat', () => {
    const opencode: ConfigView[] = [{ id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'feega/openai/gpt-6.2-sol', values: [{ id: 'feega/openai/gpt-6.2-sol', name: 'GPT', description: '' }] }];

    const model = picker(soldConfigs(opencode, EDITS, modelOf('openai/gpt-6.2-sol')!));

    expect(model.current).toBe('openai/gpt-6.2-sol');
    expect(model.values.filter((value) => value.group === 'Anthropic').map((value) => value.id)).toEqual(['opus', 'sonnet', 'haiku']);
  });
});

describe('which maker a model value belongs to', () => {
  it('knows the models Feega sells and takes every other value for Claude', () => {
    expect(makerOfValue('google/gemini-4-neon')).toBe('Google');
    expect(makerOfValue('openai/gpt-6.3-astra')).toBe('OpenAI');
    expect(makerOfValue('opus')).toBe('Anthropic');
    expect(makerOfValue('')).toBe('Anthropic');
  });

  it('finds the model of another maker a chat chose, never a Claude one', () => {
    expect(otherMakerOf({ model: 'google/gemini-4-neon' })?.label).toBe('Gemini 4 Neon');
    expect(otherMakerOf({ model: 'opus' })).toBeNull();
    expect(otherMakerOf({})).toBeNull();
    expect(otherMakerOf({ model: 'google/gemini-3.8-flash' })?.label).toBe('Gemini Helium');
  });

  it('drops the model from what was chosen', () => {
    expect(withoutModel({ model: 'opus', effort: 'high' })).toEqual({ effort: 'high' });
  });
});

describe('the maker marks in the picker', () => {
  it('has one for every maker Feega sells', () => {
    expect([...new Set(FEEGA_MODELS.filter((model) => !model.free).map((model) => model.maker))].filter((maker) => !MAKER_LOGOS[maker])).toEqual([]);
  });
});
