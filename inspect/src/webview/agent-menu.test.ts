import { describe, expect, it } from 'vitest';
import { AgentState } from '../agents/agent-state';
import { App, Scope, type FoundView } from '../agents/agent-import/found';
import { SEARCH_FROM, Toggle, after, importTitle, matches, ordered, stepped } from './agent-menu';

const found = (appLabel: string): FoundView => ({ ref: 'a.md', app: App.ClaudeCode, appLabel, scope: Scope.Repo, name: 'a', description: '', prompt: '' });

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

  it('puts the sidebar first, then hidden, then off, keeping each order', () => {
    const defs = [{ id: 1, state: AgentState.Off }, { id: 2 }, { id: 3, state: AgentState.Hidden }, { id: 4, state: AgentState.Active }, { id: 5, state: AgentState.Hidden }];

    expect(ordered(defs).map((each) => each.id)).toEqual([2, 4, 3, 5, 1]);
  });

  it('turns the eye between Active and Hidden', () => {
    expect(after(AgentState.Active, Toggle.Eye)).toBe(AgentState.Hidden);
    expect(after(AgentState.Hidden, Toggle.Eye)).toBe(AgentState.Active);
  });

  it('turns the switch between Off and Active', () => {
    expect(after(AgentState.Active, Toggle.Power)).toBe(AgentState.Off);
    expect(after(AgentState.Hidden, Toggle.Power)).toBe(AgentState.Off);
    expect(after(AgentState.Off, Toggle.Power)).toBe(AgentState.Active);
  });

  it('names the source of the import, or says agents when there are several', () => {
    expect(importTitle([found('Claude Code'), found('Claude Code')])).toBe('Import from Claude Code');
    expect(importTitle([found('Claude Code'), found('Goose')])).toBe('Import agents');
  });

  it('moves the focus with the arrows and stops at the ends', () => {
    expect(stepped(3, -1, 'ArrowDown')).toBe(0);
    expect(stepped(3, 0, 'ArrowDown')).toBe(1);
    expect(stepped(3, 2, 'ArrowDown')).toBe(2);
    expect(stepped(3, 0, 'ArrowUp')).toBe(0);
    expect(stepped(3, 1, 'End')).toBe(2);
    expect(stepped(0, -1, 'ArrowDown')).toBe(-1);
  });
});
