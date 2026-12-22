import { describe, expect, it } from 'vitest';
import type { ModeView } from './agent-session';
import { newerModel } from './model-family';

const row = (id: string, name: string): ModeView => ({ id, name, description: '' });

const CLAUDE = [row('default', 'Default (recommended)'), row('opus', 'Opus 5.6'), row('opus[1m]', 'Opus 5.6 (1M context)'), row('claude-opus-5-5', 'Opus 5.5'), row('claude-opus-4-1', 'Opus 4.1'), row('sonnet', 'Sonnet 5.6'), row('claude-sonnet-5-5', 'Sonnet 5.5')];

describe('newerModel', () => {
  it('finds the newer model of the same family', () => {
    expect(newerModel('claude', CLAUDE, 'claude-opus-5-5')?.id).toBe('opus');
  });

  it('stays inside the family', () => {
    expect(newerModel('claude', CLAUDE, 'claude-sonnet-5-5')?.id).toBe('sonnet');
  });

  it('keeps the variant of the chosen model', () => {
    const long = [...CLAUDE, row('claude-opus-5-5[1m]', 'Opus 5.5 (1M context)')];

    expect(newerModel('claude', long, 'claude-opus-5-5[1m]')?.id).toBe('opus[1m]');
  });

  it('offers nothing on the newest model', () => {
    expect(newerModel('claude', CLAUDE, 'opus')).toBeNull();
  });

  it('offers nothing when the current model is the default', () => {
    expect(newerModel('claude', CLAUDE, 'default')).toBeNull();
  });

  it('offers nothing for a provider without a parser', () => {
    expect(newerModel('gemini', CLAUDE, 'claude-opus-5-5')).toBeNull();
  });

  it('offers nothing when the current model is not listed', () => {
    expect(newerModel('claude', CLAUDE, 'unknown')).toBeNull();
  });
});
