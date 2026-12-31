import { describe, expect, it } from 'vitest';
import { SUGGESTIONS, emptyLine } from './empty-chat';

describe('the empty chat', () => {
  it('suggests three things to ask', () => {
    expect(SUGGESTIONS).toHaveLength(3);
  });

  it('invites the person to ask their agent when no chat name exists yet', () => {
    expect(emptyLine()).toBe('Ask your agent to change your project.');
  });
});
