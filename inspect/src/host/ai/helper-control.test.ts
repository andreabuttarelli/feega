import { describe, expect, it } from 'vitest';
import { descendantsOf, mentionHint, mentionOf } from './helper-control';

describe('descendants of a chat', () => {
  it('reaches helpers of helpers and leaves other chats alone', () => {
    const all = [{ id: 'p' }, { id: 'a', parent: 'p' }, { id: 'b', parent: 'a' }, { id: 'x', parent: 'q' }];

    expect(descendantsOf(all, 'p').map((each) => each.id)).toEqual(['a', 'b']);
  });
});

describe('an @ mention at the start of a message', () => {
  it('names the provider and model for that message only', () => {
    expect(mentionOf('@codex:gpt-5 fix the bug', ['claude', 'codex'])).toEqual({ provider: 'codex', model: 'gpt-5', rest: 'fix the bug' });
    expect(mentionOf('@claude review', ['claude'])).toEqual({ provider: 'claude', model: undefined, rest: 'review' });
  });

  it('ignores a word that is not a provider here', () => {
    expect(mentionOf('@bob hi', ['claude'])).toBeNull();
    expect(mentionOf('mail @claude', ['claude'])).toBeNull();
  });
});

describe('the hint for a mention', () => {
  it('asks the agent to delegate on that provider and model', () => {
    expect(mentionHint({ provider: 'codex', model: 'gpt-5', rest: 'x' })).toBe('For this message only, the user wants the work done by a helper started with feega_delegate on provider "codex", model "gpt-5".');
  });
});
