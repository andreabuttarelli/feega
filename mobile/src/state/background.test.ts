import { describe, expect, it } from 'vitest';
import type { Subagent, Thread } from '../transport/types';
import { Kind, Stop, backgroundOf, elapsedOf, lineOf, askToStop, startedAt, workAcross, type Sources } from './background';
import { runOfWire } from './runs';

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

const run = (patch: Record<string, unknown> = {}) => runOfWire({ id: 'ab12cd34', chat: 'rc', agent: 'claude', branch: 'feega/ab12cd34', prompt: 'fix the footer\nplease', status: 'working', summary: '', files: [], conflicts: [], note: null, pr: null, ...patch });

const sources = (patch: Partial<Sources>): Sources => ({ subagents: [], threads: [], runs: [], nameOf: (one) => one.agent, active: null, ...patch });

describe('work across every chat', () => {
  it('lists subagents of all chats, each with the place of its chat', () => {
    const rows = workAcross(sources({ subagents: [sub('c1', 's1'), sub('c2', 's2')], runs: [run({ chat: 'c2', status: 'review' })] }));

    expect(rows.map((row) => [row.chat, row.place])).toEqual([
      ['c1', 'main checkout'],
      ['c2', 'worktree ab12 · feega/ab12cd34']
    ]);
  });

  it('cannot stop a subagent, can stop a delegated agent and a run', () => {
    const rows = workAcross(sources({ subagents: [sub('c1', 's1')], threads: [thread({ id: 'd1', parent: 'c1' })], runs: [run()] }));

    expect(rows.map((row) => [row.kind, row.stop])).toEqual([
      [Kind.Subagent, Stop.None],
      [Kind.Delegate, Stop.Chat],
      [Kind.Run, Stop.Run]
    ]);
  });

  it('shows the task and the last step of a delegated agent', () => {
    const [row] = workAcross(sources({ threads: [thread({ id: 'd1', parent: 'c1', title: 'Update the docs', last: 'Editing intro.md' })] }));

    expect(row).toMatchObject({ title: 'Update the docs', status: 'Editing intro.md', agent: 'claude' });
  });

  it('lists a working run once with the first line of its prompt, not a second time as its delegated chat', () => {
    const rows = workAcross(sources({ threads: [thread({ id: 'rc', parent: 'c1' })], runs: [run()] }));

    expect(rows.map((row) => row.kind)).toEqual([Kind.Delegate]);
  });

  it('does not list a run that finished', () => {
    expect(workAcross(sources({ runs: [run({ status: 'review' })] }))).toEqual([]);
  });

  it('lists a working team chat, but not the one that is open', () => {
    const team = [thread({ id: 't1', slug: 'mia' }), thread({ id: 't2', slug: 'ben' })];

    expect(workAcross(sources({ threads: team, active: 't2' })).map((row) => row.chat)).toEqual(['t1']);
  });
});

describe('the chat that is open', () => {
  it('does not list its own run as background work', () => {
    expect(workAcross(sources({ runs: [run({ chat: 'c1' })], active: 'c1' }))).toEqual([]);
  });
});

describe('startedAt', () => {
  it('keeps the time the phone first saw work that has no start of its own', () => {
    const seen = new Map<string, number>();
    const [first] = startedAt(workAcross(sources({ runs: [run()] })), seen, 1000);
    const [later] = startedAt(workAcross(sources({ runs: [run()] })), seen, 9000);

    expect([first.startedAt, later.startedAt]).toEqual([1000, 1000]);
  });

  it('keeps the start a subagent reports', () => {
    const [row] = startedAt(workAcross(sources({ subagents: [sub('c1', 's1')] })), new Map(), 5000);

    expect(row.startedAt).toBe(1000);
  });
});

describe('asking before a stop', () => {
  it('asks nothing for what cannot be stopped', () => {
    const [row] = workAcross(sources({ subagents: [sub('c1', 's1')] }));

    expect(askToStop(row)).toBeNull();
  });

  it('says a run loses its worktree', () => {
    const [row] = workAcross(sources({ runs: [run()] }));

    expect(askToStop(row)).toMatchObject({ action: 'Stop and discard', body: expect.stringContaining('worktree') });
  });

  it('says a delegated agent keeps its chat', () => {
    const [row] = workAcross(sources({ threads: [thread({ id: 'd1', parent: 'c1' })] }));

    expect(askToStop(row)).toMatchObject({ action: 'Stop', body: expect.stringContaining('chat') });
  });
});
