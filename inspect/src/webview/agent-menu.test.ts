import { describe, expect, it } from 'vitest';
import { AgentState } from '../agents/agent-state';
import { SEARCH_FROM, STATE_LABEL, matches, sourceOf } from './agent-menu';

describe('agent menu', () => {
  it('searches name and description, ignoring case', () => {
    expect(matches('REV', 'Code reviewer', 'Reads diffs')).toBe(true);
    expect(matches('diff', 'Code reviewer', 'Reads diffs')).toBe(true);
    expect(matches('zzz', 'Code reviewer', 'Reads diffs')).toBe(false);
    expect(matches('', 'Code reviewer', '')).toBe(true);
  });

  it('shows the search from more than ten agents', () => {
    expect(SEARCH_FROM).toBe(10);
  });

  it('says where an agent comes from', () => {
    expect(sourceOf(undefined)).toBe('Made in Feega');
    expect(sourceOf('.claude/agents/reviewer.md')).toBe('Imported from .claude/agents/reviewer.md');
  });

  it('names every state', () => {
    expect(Object.values(AgentState).map((state) => STATE_LABEL[state])).toEqual(['Active', 'Hidden', 'Off']);
  });
});
