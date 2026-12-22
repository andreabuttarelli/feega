import { describe, expect, it } from 'vitest';
import type { Subagent, Thread } from '../transport/types';
import { Kind, backgroundOf, elapsedOf, lineOf } from './background';

const sub = (chat: string, id: string): Subagent => ({ id, chat, name: 'Explore', startedAt: 1000, status: 'Reading a.ts' });
const thread = (patch: Partial<Thread>): Thread => ({ id: 't', agent: 'claude', title: 'T', last: '', updatedAt: 1, running: true, project: 'p', parent: null, ...patch });

describe('background work of one chat', () => {
  it('lists the subagents of that chat only', () => {
    const rows = backgroundOf('c1', [sub('c1', 's1'), sub('c2', 's2')], []);

    expect(rows.map((row) => row.id)).toEqual(['subagent:s1']);
    expect(rows[0].stoppable).toBe(false);
  });

  it('lists the chats it delegated to while they work, and lets them stop', () => {
    const rows = backgroundOf('c1', [], [thread({ id: 'd1', parent: 'c1' }), thread({ id: 'd2', parent: 'c1', running: false }), thread({ id: 'd3', parent: 'other' })]);

    expect(rows.map((row) => [row.kind, row.chat, row.stoppable])).toEqual([[Kind.Delegate, 'd1', true]]);
  });
});

describe('lineOf', () => {
  it('counts and names what is working', () => {
    expect(lineOf(backgroundOf('c', [sub('c', 'a')], []))).toBe('1 subagent working');
    expect(lineOf(backgroundOf('c', [sub('c', 'a'), sub('c', 'b')], []))).toBe('2 subagents working');
    expect(lineOf(backgroundOf('c', [sub('c', 'a')], [thread({ id: 'd', parent: 'c' })]))).toBe('2 agents working');
  });
});

describe('elapsedOf', () => {
  it('reads as a clock', () => {
    expect(elapsedOf(0, 65_000)).toBe('01:05');
    expect(elapsedOf(0, 3_725_000)).toBe('1:02:05');
    expect(elapsedOf(null, 5)).toBe('');
  });
});
