import { describe, expect, it } from 'vitest';
import { SUGGESTIONS, emptyLine } from './empty-chat';

describe('the empty chat', () => {
  it('suggests three things to ask', () => {
    expect(SUGGESTIONS).toHaveLength(3);
  });

  it('invites the person to ask Feego, the only name they see', () => {
    expect(emptyLine()).toBe('Ask Feego to change your project.');
  });
});
