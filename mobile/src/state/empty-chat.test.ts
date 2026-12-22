import { describe, expect, it } from 'vitest';
import { SUGGESTIONS, emptyLine } from './empty-chat';

describe('the empty chat', () => {
  it('suggests three things to ask', () => {
    expect(SUGGESTIONS).toHaveLength(3);
  });

  it('invites the person to ask the agent by name', () => {
    expect(emptyLine('Designer')).toBe('Ask Designer to change your project.');
  });

  it('asks for any agent when none is chosen yet', () => {
    expect(emptyLine('')).toBe('Ask an agent to change your project.');
  });
});
