import { describe, expect, it } from 'vitest';
import { FREE_SUGGESTIONS, Reach, SUGGESTIONS, emptyLine } from './empty-chat';

describe('the empty chat', () => {
  it('suggests three things to ask', () => {
    expect(SUGGESTIONS).toHaveLength(3);
  });

  it('offers to look through projects only where the agent can see them', () => {
    expect(FREE_SUGGESTIONS[Reach.Projects]).toContain('Look through my projects');
    expect(FREE_SUGGESTIONS[Reach.ChatOnly]).not.toContain('Look through my projects');
  });

  it('invites the person to ask their agent when no chat name exists yet', () => {
    expect(emptyLine()).toBe('Ask your agent to change your project.');
  });
});
