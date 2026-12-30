import { describe, expect, it } from 'vitest';
import { ConfigCategory, type Config, type Option } from '../transport/types';
import { chipOf, creditsOf, effortOf, groupsOf, highlightModels, modelOf } from './models';

const row = (id: string, name: string, description = ''): Option => ({ id, name, description });

const CLAUDE_LONG = [
  row('default', 'Default (recommended)', 'Opus 5.6'),
  row('opus', 'Opus 5.6'),
  row('opus[1m]', 'Opus 5.6 (1M context)'),
  row('claude-opus-5-5', 'Opus 5.5'),
  row('fable', 'Fable 5.2'),
  row('claude-fable-5-1', 'Fable 5.1'),
  row('sonnet', 'Sonnet 5.6'),
  row('claude-sonnet-5-5', 'Sonnet 5.5'),
  row('haiku', 'Haiku 5.5'),
  row('claude-haiku-4-5', 'Haiku 4.5')
];

const ids = (rows: Option[]) => rows.map((each) => each.id);

describe('the short list of models', () => {
  it('shows a short list whole, with nothing under More models', () => {
    const few = CLAUDE_LONG.slice(0, 4);

    expect(highlightModels('claude', few, 'opus')).toEqual({ shown: few, more: [] });
  });

  it('keeps the newest of each family and the current model, the rest goes under More models', () => {
    const { shown, more } = highlightModels('claude', CLAUDE_LONG, 'claude-haiku-4-5');

    expect(ids(shown)).toEqual(['opus', 'fable', 'sonnet', 'haiku', 'claude-haiku-4-5']);
    expect(ids(more)).toEqual(['default', 'opus[1m]', 'claude-opus-5-5', 'claude-fable-5-1', 'claude-sonnet-5-5']);
  });

  it('shows everything when the provider has no known naming', () => {
    expect(highlightModels('opencode', CLAUDE_LONG, 'opus')).toEqual({ shown: CLAUDE_LONG, more: [] });
  });

  it('shows everything when a name does not parse', () => {
    const odd = [...CLAUDE_LONG, row('weird', 'Something else')];

    expect(highlightModels('claude', odd, 'opus')).toEqual({ shown: odd, more: [] });
  });

  it('reads Codex names, version first', () => {
    const codex = ['5.6 Sol', '5.5 Sol', '5.4 Sol', '6 Luna', '5.6 Luna', '5.5 Luna'].map((name) => row(name, name));

    expect(ids(highlightModels('codex', codex, '5.6 Sol').shown)).toEqual(['5.6 Sol', '6 Luna']);
  });
});

const model: Config = { id: 'model', name: 'Model', category: ConfigCategory.Model, current: 'opus', values: [row('opus', 'Opus 5.6'), row('haiku', 'Haiku 5.5')] };
const effort: Config = { id: 'effort', name: 'Effort', category: ConfigCategory.Effort, current: 'high', values: [row('low', 'Low'), row('high', 'High')] };

describe('the chip above the keyboard', () => {
  it('names the model and the effort', () => {
    expect(chipOf([model, effort])).toEqual({ model: 'Opus 5.6', effort: 'High' });
  });

  it('has nothing for a chat whose agent offers neither', () => {
    expect(chipOf([])).toEqual({ model: null, effort: null });
  });

  it('falls back to the raw value when the list does not hold it', () => {
    expect(chipOf([{ ...model, current: 'mystery' }]).model).toBe('mystery');
  });

  it('finds each picker by its category', () => {
    expect(modelOf([effort, model])?.id).toBe('model');
    expect(effortOf([model, effort])?.id).toBe('effort');
    expect(effortOf([model])).toBeUndefined();
  });
});

describe('the model list by maker', () => {
  const value = (id: string, group?: string) => ({ id, name: id, description: '', ...(group && { group }) });

  it('puts the popular models first, by rank, and lists each model once', () => {
    const values = [{ ...value('a', 'Anthropic'), popular: 1 }, value('b', 'Anthropic'), { ...value('c', 'Free'), popular: 0 }];

    expect(groupsOf(values).map((group) => [group.label, group.values.map((one) => one.id)])).toEqual([
      ['Popular', ['c', 'a']],
      ['Anthropic', ['b']]
    ]);
  });

  it('keeps one unlabelled group when no model has a maker', () => {
    expect(groupsOf([value('a'), value('b')])).toEqual([{ label: null, values: [value('a'), value('b')] }]);
  });

  it('starts a group at every change of maker, in the order given', () => {
    expect(groupsOf([value('a', 'Anthropic'), value('b', 'Anthropic'), value('c', 'OpenAI')]).map((group) => [group.label, group.values.map((one) => one.id)])).toEqual([
      ['Anthropic', ['a', 'b']],
      ['OpenAI', ['c']]
    ]);
  });
});

describe('creditsOf', () => {
  it('says credit once and credits otherwise', () => {
    expect([creditsOf(1), creditsOf(9)]).toEqual(['~1 credit', '~9 credits']);
  });
});
