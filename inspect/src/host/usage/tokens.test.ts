import { describe, expect, it } from 'vitest';
import { Program, counted, programOf, turnOf } from './tokens';

const turn = (reply: unknown, model = 'picked') => turnOf(reply, model, 't1')!;

const camel = (over: Record<string, number> = {}) => ({ inputTokens: 100, outputTokens: 20, cachedInputTokens: 900, totalTokens: 1020, ...over });

describe('what one answer used, per program', () => {
  it('takes the per-model rows of Claude Code, where input leaves the cache out', () => {
    const reply = { usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, _meta: { quota: { model_usage: [{ model: 'claude-sonnet-5-6', token_count: camel({ cachedWriteTokens: 50 }) }, { model: 'claude-haiku-5-5', token_count: camel() }] } } };

    expect(counted(Program.Claude, turn(reply))).toEqual([
      { model: 'claude-sonnet-5-6', tokens: { input: 100, output: 20, cachedRead: 900, cachedWrite: 50 } },
      { model: 'claude-haiku-5-5', tokens: { input: 100, output: 20, cachedRead: 900, cachedWrite: 0 } }
    ]);
  });

  it('does not add the reasoning Codex already has inside output', () => {
    const reply = { _meta: { quota: { model_usage: [{ model: 'gpt-6.2-sol', token_count: camel({ cacheWriteInputTokens: 7, reasoningOutputTokens: 15 }) }] } } };

    expect(counted(Program.Codex, turn(reply))).toEqual([{ model: 'gpt-6.2-sol', tokens: { input: 100, output: 20, cachedRead: 900, cachedWrite: 7 } }]);
  });

  it('adds the reasoning OpenCode keeps apart', () => {
    const reply = { usage: { inputTokens: 100, outputTokens: 20, thoughtTokens: 5, cachedReadTokens: 900, cachedWriteTokens: 3, totalTokens: 1028 } };

    expect(counted(Program.OpenCode, turn(reply))).toEqual([{ model: 'picked', tokens: { input: 100, output: 25, cachedRead: 900, cachedWrite: 3 } }]);
  });

  it('takes the cache out of the input of Gemini, so it is not counted twice', () => {
    const reply = { usage: { inputTokens: 1000, outputTokens: 20, thoughtTokens: 5, cachedReadTokens: 900, totalTokens: 1020 }, _meta: { quota: { model_usage: [{ model: 'gemini-4-neon', token_count: { input_tokens: 1000, output_tokens: 20 } }] } } };

    expect(counted(Program.Gemini, turn(reply))).toEqual([{ model: 'gemini-4-neon', tokens: { input: 100, output: 25, cachedRead: 900, cachedWrite: 0 } }]);
  });

  it('counts nothing when the answer carries no numbers', () => {
    expect(turnOf({ stopReason: 'end_turn' }, 'm', 't1')).toBeNull();
    expect(turnOf({ usage: null, _meta: { quota: { model_usage: [] } } }, 'm', 't1')).toBeNull();
  });

  it('keeps numbers and a short model name, nothing else of the answer', () => {
    const found = turn({ usage: { inputTokens: 4, outputTokens: 2, totalTokens: 6, note: 'secret' }, userMessageId: 'u1' }, 'x'.repeat(500));

    expect(found).toEqual({ id: 't1', model: 'x'.repeat(80), usage: { inputTokens: 4, outputTokens: 2 }, rows: [] });
  });

  it('knows which program answered', () => {
    expect(programOf('claude', false)).toBe(Program.Claude);
    expect(programOf('feega', false)).toBe(Program.Claude);
    expect(programOf('feega', true)).toBe(Program.OpenCode);
    expect(programOf('gemini', false)).toBe(Program.Gemini);
    expect(programOf('cursor', false)).toBeNull();
  });
});
