import { describe, expect, it } from 'vitest';
import type { ModeView } from '../host/ai/agent-session';
import { AcpId } from '../host/ai/acp-agents';
import { highlightModels } from './model-highlights';

const row = (id: string, name: string, description = ''): ModeView => ({ id, name, description });

const CLAUDE_REAL = [
  row('default', 'Default (recommended)', 'Opus'),
  row('opus', 'Opus 5.6', 'Opus 5.6 · For complex work and everyday tasks'),
  row('fable', 'Fable 5.2', 'Fable 5.2 · For your toughest challenges'),
  row('sonnet', 'Sonnet 5.6', 'Sonnet 5.6 · Most efficient for simpler tasks'),
  row('haiku', 'Haiku 5.5', 'Haiku 5.5 · Fastest for quick answers')
];

const CODEX_REAL = [row('gpt-5.6-sol', '5.6 Sol'), row('gpt-6-luna', '6 Luna', 'Fast and affordable model for easier tasks.'), row('gpt-5.6-luna', '5.6 Luna', 'Legacy fast model for simpler tasks.')];

const CLAUDE_LONG = [
  row('default', 'Default (recommended)', 'Opus 5.6'),
  row('opus', 'Opus 5.6'),
  row('opus[1m]', 'Opus 5.6 (1M context)'),
  row('claude-opus-5-5', 'Opus 5.5'),
  row('claude-opus-4-1', 'Opus 4.1'),
  row('fable', 'Fable 5.2'),
  row('claude-fable-5-1', 'Fable 5.1'),
  row('sonnet', 'Sonnet 5.6'),
  row('sonnet[1m]', 'Sonnet 5.6 (1M context)'),
  row('claude-sonnet-5-5', 'Sonnet 5.5'),
  row('haiku', 'Haiku 5.5'),
  row('claude-haiku-4-5', 'Haiku 4.5')
];

const ids = (rows: ModeView[]) => rows.map((r) => r.id);

describe('the highlighted models', () => {
  it('shows a short list whole, with no more row', () => {
    expect(highlightModels(AcpId.Claude, CLAUDE_REAL, 'opus')).toEqual({ shown: CLAUDE_REAL, more: [] });
    expect(highlightModels(AcpId.Codex, CODEX_REAL, 'gpt-5.6-sol')).toEqual({ shown: CODEX_REAL, more: [] });
  });

  it('keeps the newest of each Claude family and hides the default that repeats one', () => {
    const { shown, more } = highlightModels(AcpId.Claude, CLAUDE_LONG, 'opus');

    expect(ids(shown)).toEqual(['opus', 'fable', 'sonnet', 'haiku']);
    expect(ids(more)).toEqual(['default', 'opus[1m]', 'claude-opus-5-5', 'claude-opus-4-1', 'claude-fable-5-1', 'sonnet[1m]', 'claude-sonnet-5-5', 'claude-haiku-4-5']);
  });

  it('keeps the default when it names a model nobody else shows', () => {
    const list = CLAUDE_LONG.map((r) => (r.id === 'default' ? row('default', 'Default (recommended)', 'Best available') : r));

    expect(ids(highlightModels(AcpId.Claude, list, 'opus').shown)[0]).toBe('default');
  });

  it('replaces the older version by itself when a newer one is reported', () => {
    const list = [...CLAUDE_LONG, row('claude-opus-5-7', 'Opus 5.7')];

    expect(ids(highlightModels(AcpId.Claude, list, 'fable').shown)).toContain('claude-opus-5-7');
    expect(ids(highlightModels(AcpId.Claude, list, 'fable').shown)).not.toContain('opus');
  });

  it('always shows the model in use, even an older one', () => {
    const { shown } = highlightModels(AcpId.Claude, CLAUDE_LONG, 'claude-opus-4-1');

    expect(ids(shown)).toEqual(['opus', 'claude-opus-4-1', 'fable', 'sonnet', 'haiku']);
  });

  it('shows a variant of the newest model when it is the one in use', () => {
    expect(ids(highlightModels(AcpId.Claude, CLAUDE_LONG, 'sonnet[1m]').shown)).toContain('sonnet[1m]');
  });

  it('keeps the newest of each Codex family', () => {
    const list = [...CODEX_REAL, row('gpt-5.5-sol', '5.5 Sol'), row('gpt-5.5-luna', '5.5 Luna'), row('gpt-5.4-sol', '5.4 Sol')];

    expect(ids(highlightModels(AcpId.Codex, list, 'gpt-5.6-sol').shown)).toEqual(['gpt-5.6-sol', 'gpt-6-luna']);
  });

  it('shows the whole list when a name cannot be parsed', () => {
    const list = [...CLAUDE_LONG, row('mystery', 'Something else')];

    expect(highlightModels(AcpId.Claude, list, 'opus')).toEqual({ shown: list, more: [] });
  });

  it('shows the whole list for a provider without a parser', () => {
    expect(highlightModels(AcpId.Gemini, CLAUDE_LONG, 'opus')).toEqual({ shown: CLAUDE_LONG, more: [] });
    expect(highlightModels(null, CLAUDE_LONG, 'opus')).toEqual({ shown: CLAUDE_LONG, more: [] });
  });
});
