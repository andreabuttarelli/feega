import { describe, expect, it } from 'vitest';
import { AgentEventKind, ToolStatus, type AgentEvent, type ToolView } from './agent-session';
import { subagentTracker } from './subagents';

const tool = (over: Partial<ToolView>): AgentEvent => ({ kind: AgentEventKind.Tool, tool: { id: 't1', title: 'Task', kind: 'think', status: ToolStatus.Running, diffs: [], ...over } });

const tracker = () => {
  let clock = 1000;
  const tick = (ms: number) => (clock += ms);

  return { tick, tracked: subagentTracker(() => clock) };
};

describe('subagent tracker', () => {
  it('counts a subagent tool call while it runs', () => {
    const { tracked } = tracker();

    expect(tracked.heard('c1', tool({ id: 'a', subagent: 'Audit headings' }))).toBe(true);

    expect(tracked.list()).toEqual([{ id: 'a', chat: 'c1', name: 'Audit headings', startedAt: 1000, status: 'Starting' }]);
  });

  it('ignores ordinary tool calls', () => {
    const { tracked } = tracker();

    expect(tracked.heard('c1', tool({ id: 'a', title: 'Edit app.css', kind: 'edit' }))).toBe(false);

    expect(tracked.list()).toEqual([]);
  });

  it('keeps the first start time when the same call updates', () => {
    const { tick, tracked } = tracker();
    tracked.heard('c1', tool({ id: 'a', subagent: 'Audit', status: ToolStatus.Pending }));
    tick(500);

    expect(tracked.heard('c1', tool({ id: 'a', subagent: 'Audit', status: ToolStatus.Running }))).toBe(false);

    expect(tracked.list()[0].startedAt).toBe(1000);
  });

  it('shows the latest tool the subagent used as its status', () => {
    const { tracked } = tracker();
    tracked.heard('c1', tool({ id: 'a', subagent: 'Audit' }));

    expect(tracked.heard('c1', tool({ id: 'b', title: 'Read app.css', kind: 'read', parent: 'a' }))).toBe(true);
    expect(tracked.heard('c1', tool({ id: 'c', title: 'Grep h1', kind: 'search', parent: 'a' }))).toBe(true);

    expect(tracked.list()[0].status).toBe('Grep h1');
  });

  it('removes a subagent when its call finishes or fails', () => {
    const { tracked } = tracker();
    tracked.heard('c1', tool({ id: 'a', subagent: 'One' }));
    tracked.heard('c1', tool({ id: 'b', subagent: 'Two' }));

    expect(tracked.heard('c1', tool({ id: 'a', subagent: 'One', status: ToolStatus.Done }))).toBe(true);
    expect(tracked.heard('c1', tool({ id: 'b', subagent: 'Two', status: ToolStatus.Failed }))).toBe(true);

    expect(tracked.list()).toEqual([]);
  });

  it('removes every subagent of a chat when its turn ends', () => {
    const { tracked } = tracker();
    tracked.heard('c1', tool({ id: 'a', subagent: 'One' }));
    tracked.heard('c1', tool({ id: 'b', subagent: 'Two' }));
    tracked.heard('c2', tool({ id: 'a', subagent: 'Other chat' }));

    expect(tracked.heard('c1', { kind: AgentEventKind.Done, reason: 'end_turn' })).toBe(true);

    expect(tracked.list().map((s) => s.name)).toEqual(['Other chat']);
  });

  it('does not change when a turn ends with nothing running', () => {
    const { tracked } = tracker();

    expect(tracked.heard('c1', { kind: AgentEventKind.Failed, reason: 'x' })).toBe(false);
  });

  it('lists the oldest first', () => {
    const { tick, tracked } = tracker();
    tracked.heard('c1', tool({ id: 'a', subagent: 'First' }));
    tick(10);
    tracked.heard('c2', tool({ id: 'a', subagent: 'Second' }));
    tick(10);
    tracked.heard('c1', tool({ id: 'b', subagent: 'Third' }));

    expect(tracked.list().map((s) => s.name)).toEqual(['First', 'Second', 'Third']);
  });
});
