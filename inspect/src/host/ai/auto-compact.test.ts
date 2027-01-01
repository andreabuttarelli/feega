import { describe, expect, it } from 'vitest';
import { meterLine, Compaction, CompactChoice, choicesFor, parseTokens, resolveCompaction, withCompaction } from './auto-compact';

describe('a custom number of tokens', () => {
  it('accepts 250k and 250000 alike', () => {
    expect(parseTokens('250k')).toBe(250_000);
    expect(parseTokens('250000')).toBe(250_000);
    expect(parseTokens(' 1.5M ')).toBe(1_500_000);
  });

  it('rejects text and zero', () => {
    expect(parseTokens('lots')).toBeNull();
    expect(parseTokens('0')).toBeNull();
  });
});

describe('the choices offered for a model', () => {
  it('hides the presets above the model limit', () => {
    expect(choicesFor(450_000)).toEqual([300_000, 400_000]);
    expect(choicesFor(1_000_000)).toEqual([300_000, 400_000, 500_000]);
  });

  it('offers no preset while the limit is unknown', () => {
    expect(choicesFor(null)).toEqual([]);
  });
});

describe('what applies to a chat', () => {
  it('sets nothing for the agent\'s own limit', () => {
    expect(resolveCompaction({ kind: CompactChoice.Agent }, 1_000_000)).toEqual({ tokens: null, note: null });
  });

  it('uses the chosen number when it fits', () => {
    expect(resolveCompaction({ kind: CompactChoice.Tokens, tokens: 400_000 }, 1_000_000)).toEqual({ tokens: 400_000, note: null });
  });

  it('falls back to the agent\'s limit and says so when the model is smaller', () => {
    expect(resolveCompaction({ kind: CompactChoice.Tokens, tokens: 400_000 }, 200_000)).toEqual({ tokens: null, note: 'This model has 200K, below 400K. The agent\'s limit applies.' });
  });

  it('waits when the limit is unknown', () => {
    expect(resolveCompaction({ kind: CompactChoice.Tokens, tokens: 400_000 }, null)).toEqual({ tokens: 400_000, note: null });
  });
});

describe('passing it to the provider at start', () => {
  const launch = { command: 'x', args: ['a'], env: { K: 'v' } };

  it('uses the variable Claude Code reads', () => {
    expect(withCompaction(launch, 'claude', 400_000, 1_000_000).env).toEqual({ K: 'v', CLAUDE_CODE_AUTO_COMPACT_WINDOW: '400000' });
  });

  it('uses the config the Codex adapter merges, never the user\'s file', () => {
    expect(JSON.parse(withCompaction(launch, 'codex', 400_000, 1_000_000).env!.CODEX_CONFIG)).toEqual({ model_auto_compact_token_limit: 400_000 });
  });

  it('keeps room free for OpenCode, which sets a buffer', () => {
    expect(JSON.parse(withCompaction({ ...launch, env: { OPENCODE_CONFIG_CONTENT: '{"model":"a/b"}' } }, 'opencode', 400_000, 1_000_000).env!.OPENCODE_CONFIG_CONTENT)).toEqual({ model: 'a/b', compaction: { buffer: 600_000 } });
    expect(JSON.parse(withCompaction(launch, 'opencode', 400_000, 1_000_000).env!.OPENCODE_CONFIG_CONTENT)).toEqual({ compaction: { buffer: 600_000 } });
  });

  it('leaves a provider with no setting untouched', () => {
    expect(withCompaction(launch, 'cursor', 400_000, 1_000_000)).toEqual(launch);
    expect(Compaction.cursor).toBeUndefined();
  });

  it('leaves everything untouched when nothing is chosen', () => {
    expect(withCompaction(launch, 'claude', null, 1_000_000)).toEqual(launch);
  });
});

describe('the line in the context meter', () => {
  it('says where it compacts and marks the spot', () => {
    expect(meterLine(120_000, 1_000_000, { kind: CompactChoice.Tokens, tokens: 400_000 }, true, 'Claude Code')).toEqual({ text: '120K of 1M, compacts at 400K', markAt: 40, note: null });
  });

  it('names the provider that decides when it has no setting', () => {
    expect(meterLine(120_000, 1_000_000, { kind: CompactChoice.Agent }, false, 'Cursor').text).toBe('120K of 1M, decided by Cursor');
  });

  it('says so when a smaller model drops the choice', () => {
    const line = meterLine(50_000, 200_000, { kind: CompactChoice.Tokens, tokens: 400_000 }, true, 'Claude Code');

    expect(line).toMatchObject({ text: '50K of 200K, compacts at the agent\'s limit', markAt: null });
    expect(line.note).toContain('below 400K');
  });
});
