import { describe, expect, it } from 'vitest';
import type { ChatRow } from '../messages';
import type { RunView } from '../host/agent-runs/run-view';
import { RunStatus } from '../host/agent-runs/run-view';
import type { RoutineRow } from '../host/routines/rows';
import type { SubagentView } from '../host/ai/subagents';
import { BackgroundKind, backgroundWatch, elapsedText, type Sources } from './background-agents';

const chat = (over: Partial<ChatRow>): ChatRow => ({ id: 'c1', agent: 'claude' as never, slug: null, title: 'Fix the hero', updatedAt: 1, running: false, ...over });
const sub = (over: Partial<SubagentView>): SubagentView => ({ id: 's1', chat: 'c1', name: 'Audit headings', startedAt: 1000, status: 'Starting', ...over });
const run = (over: Partial<RunView>): RunView => ({ id: 'r1', chat: 'c1', agent: 'claude', branch: 'feega/r1', prompt: 'Tighten the pricing page', status: RunStatus.Working, summary: '', plan: [], files: [], conflicts: [], note: null, pr: null, ...over });
const routine = (over: Partial<RoutineRow>): RoutineRow => ({ id: 'seo', name: 'Weekly SEO', enabled: true, trigger: 'Every Monday', agent: 'growth', scope: ['/'], next: null, runsToday: 0, runsPerDay: 1, hook: null, needsHost: false, history: [], running: true, ...over });

const empty: Sources = { subagents: [], runs: [], routines: [], chats: [], activeChat: null, names: {} };

const watch = () => {
  let clock = 5000;

  return { tick: (ms: number) => (clock += ms), watched: backgroundWatch(() => clock) };
};

describe('background agents', () => {
  it('is empty when nothing works', () => {
    expect(watch().watched.update(empty)).toEqual([]);
  });

  it('counts a subagent with its parent chat title, host start time and latest tool', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, subagents: [sub({ status: 'Read app.css' })], chats: [chat({})] });

    expect(items).toEqual([{ id: 'subagent:c1:s1', kind: BackgroundKind.Subagent, title: 'Audit headings', parent: 'Fix the hero', chat: 'c1', startedAt: 1000, status: 'Read app.css', ref: 's1' }]);
  });

  it('names the parent chat by the first line of its title', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, subagents: [sub({})], chats: [chat({ title: 'Audit the page\nsubagents 5000' })] });

    expect(items[0].parent).toBe('Audit the page');
  });

  it('counts only runs that are working', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, runs: [run({}), run({ id: 'r2', status: RunStatus.Review }), run({ id: 'r3', status: RunStatus.Failed })] });

    expect(items.map((i) => [i.kind, i.ref])).toEqual([[BackgroundKind.Run, 'r1']]);
  });

  it('counts only routines that are running', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, routines: [routine({}), routine({ id: 'idle', running: false })] });

    expect(items.map((i) => [i.kind, i.title, i.parent])).toEqual([[BackgroundKind.Routine, 'Weekly SEO', 'growth']]);
  });

  it('counts a team agent chat that works, named after the agent', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, chats: [chat({ slug: 'copy', running: true, last: 'Rewriting the footer' }), chat({ id: 'c2', slug: 'qa', running: false })], names: { copy: 'Copy Editor' } });

    expect(items.map((i) => [i.kind, i.title, i.parent, i.status, i.chat])).toEqual([[BackgroundKind.Team, 'Fix the hero', 'Copy Editor', 'Rewriting the footer', 'c1']]);
  });

  it('does not count the chat the user is looking at as a background agent', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, chats: [chat({ slug: 'copy', running: true })], activeChat: 'c1' });

    expect(items).toEqual([]);
  });

  it('keeps the subagents of the chat the user is looking at', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, subagents: [sub({})], chats: [chat({ slug: 'copy', running: true })], activeChat: 'c1' });

    expect(items.map((i) => i.kind)).toEqual([BackgroundKind.Subagent]);
  });

  it('counts a detached run once, not again as its working chat', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, runs: [run({})], chats: [chat({ slug: 'copy', running: true })] });

    expect(items.map((i) => i.kind)).toEqual([BackgroundKind.Run]);
  });

  it('counts a delegated chat that works, under the chat that started it', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, chats: [chat({}), chat({ id: 'c2', parent: 'c1', title: 'Audit footer', running: true, last: 'Reading app.css' })] });

    expect(items.map((i) => [i.kind, i.title, i.parent, i.status, i.chat])).toEqual([[BackgroundKind.Delegate, 'Audit footer', 'Fix the hero', 'Reading app.css', 'c2']]);
  });

  it('counts a delegated run once when it also works in a worktree', () => {
    const { watched } = watch();

    const items = watched.update({ ...empty, runs: [run({ chat: 'c2' })], chats: [chat({}), chat({ id: 'c2', parent: 'c1', title: 'Audit footer', running: true })] });

    expect(items.map((i) => i.kind)).toEqual([BackgroundKind.Delegate]);
  });

  it('stamps a run when it first shows up and keeps that time', () => {
    const { tick, watched } = watch();
    const sources = { ...empty, runs: [run({})] };
    watched.update(sources);
    tick(7000);

    expect(watched.update(sources)[0].startedAt).toBe(5000);
  });

  it('drops an item when it finishes and starts its clock again if it returns', () => {
    const { tick, watched } = watch();
    const working = { ...empty, runs: [run({})] };
    watched.update(working);
    tick(3000);

    expect(watched.update({ ...empty, runs: [run({ status: RunStatus.Review })] })).toEqual([]);
    tick(3000);

    expect(watched.update(working)[0].startedAt).toBe(11000);
  });

  it('lists the oldest first', () => {
    const { tick, watched } = watch();
    watched.update({ ...empty, routines: [routine({})] });
    tick(100);

    const items = watched.update({ ...empty, routines: [routine({})], subagents: [sub({ startedAt: 6000 })], runs: [run({})] });

    expect(items.map((i) => i.kind)).toEqual([BackgroundKind.Routine, BackgroundKind.Run, BackgroundKind.Subagent]);
  });
});

describe('elapsed time', () => {
  it.each([
    [0, '0s'],
    [999, '0s'],
    [12_000, '12s'],
    [185_000, '3m 05s'],
    [3_720_000, '1h 02m'],
    [-5000, '0s']
  ])('writes %d ms as %s', (ms, text) => {
    expect(elapsedText(ms)).toBe(text);
  });
});
