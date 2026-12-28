import { describe, expect, it } from 'vitest';
import { DIRECTIONS_RULE } from '../../../packages/boards/src/prototype';
import { LEAD, rolePrompt } from './agent-def';

describe('the chat rules for exploring', () => {
  it('carry the same directions text as the board tool, with no fixed count', () => {
    const prompt = rolePrompt(LEAD, [], true);

    expect(prompt).toContain(DIRECTIONS_RULE);
    expect(DIRECTIONS_RULE).not.toMatch(/\b(three|four|five|\d+) directions/i);
  });

  it('are left out when the agent cannot show', () => {
    expect(rolePrompt(LEAD, [], false)).not.toContain(DIRECTIONS_RULE);
  });
});
