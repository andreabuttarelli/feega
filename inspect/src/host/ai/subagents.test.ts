import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentEventKind, ConfigCategory, TaskKind, TaskState, ToolStatus, type AgentEvent, type TaskView, type ToolView } from './agent-session';
import { FOREGROUND_COMMAND_MS, subagentTracker } from './subagents';
import { taskWatch } from './task-watch';
import { modelSwitch } from './model-switch';
import { Phase } from './model-upgrade';
import type { ProcessInfo } from '../process-tree';

afterEach(() => vi.useRealTimers());

const commandTool = (over: Partial<ToolView> = {}): ToolView => ({
  id: 'cmd-1',
  title: 'sleep 30',
  kind: 'execute',
  status: ToolStatus.Running,
  diffs: [],
  command: 'sleep 30',
  ...over
});

const toolEvent = (tool: ToolView): AgentEvent => ({ kind: AgentEventKind.Tool, tool });

const taskEvent = (task: TaskView): AgentEvent => ({ kind: AgentEventKind.Task, task });

const configs = (current: string) => [
  {
    id: 'model',
    name: 'Model',
    category: ConfigCategory.Model,
    current,
    values: [
      { id: 'sonnet', name: 'Sonnet 5.6', description: '' },
      { id: 'sonnet-new', name: 'Sonnet 5.7', description: '' }
    ]
  }
];

describe('a command a chat runs', () => {
  it('lists a long foreground command from standard ACP data, and only after the limit', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    const due = vi.fn();
    const tracker = subagentTracker(Date.now, due);

    tracker.heard('c1', toolEvent(commandTool({ input: { description: 'Long build' } })));

    expect(tracker.commands()).toEqual([]);
    expect(tracker.running('c1')).toBe(false);

    vi.advanceTimersByTime(FOREGROUND_COMMAND_MS - 1);
    expect(tracker.commands()).toEqual([]);
    expect(due).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(due).toHaveBeenCalledTimes(1);
    expect(tracker.commands()).toEqual([{ id: 'cmd-1', chat: 'c1', title: 'Long build', command: 'sleep 30', startedAt: 1_000 }]);
  });

  it('keeps one row when a foreground command becomes a background one, past the turn end, until it ends', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    const tracker = subagentTracker(Date.now);

    tracker.heard('c1', toolEvent(commandTool()));
    vi.advanceTimersByTime(FOREGROUND_COMMAND_MS);
    expect(tracker.commands()).toHaveLength(1);

    tracker.heard('c1', toolEvent(commandTool({ status: ToolStatus.Done })));
    tracker.heard('c1', taskEvent({ id: 'cmd-1', kind: TaskKind.Command, title: 'sleep 30', status: 'sleep 30', command: 'sleep 30', state: TaskState.Running }));
    tracker.heard('c1', { kind: AgentEventKind.Done, reason: 'end_turn' });

    expect(tracker.commands()).toEqual([{ id: 'cmd-1', chat: 'c1', title: 'sleep 30', command: 'sleep 30', startedAt: 1_000, background: true }]);
    expect(tracker.active('c1')).toBe(true);

    tracker.heard('c1', taskEvent({ id: 'cmd-1', kind: TaskKind.Command, title: 'sleep 30', status: 'sleep 30', command: 'sleep 30', state: TaskState.Done }));

    expect(tracker.commands()).toEqual([]);
    expect(tracker.active('c1')).toBe(false);
  });
  it('keeps a background subagent past the turn end and leaves it at its own end', () => {
    const tracker = subagentTracker(() => 1_000);
    const launch: ToolView = { id: 'task-1', title: 'Audit', kind: 'think', status: ToolStatus.Running, diffs: [], subagent: 'Audit', background: true };

    tracker.heard('c1', toolEvent(launch));
    tracker.heard('c1', toolEvent({ ...launch, status: ToolStatus.Done }));
    tracker.heard('c1', { kind: AgentEventKind.Done, reason: 'end_turn' });

    expect(tracker.list()).toEqual([{ id: 'task-1', chat: 'c1', name: 'Audit', startedAt: 1_000, status: 'Starting', background: true }]);
    expect(tracker.running('c1')).toBe(false);

    tracker.heard('c1', taskEvent({ id: 'task-1', kind: TaskKind.Subagent, title: 'Audit', status: 'idle', state: TaskState.Done }));

    expect(tracker.list()).toEqual([]);
  });
});

describe('commands that outlive their tool call', () => {
  afterEach(() => vi.useRealTimers());

  it('stays listed until its process exits and never lists an MCP server', async () => {
    vi.useFakeTimers();
    const base: ProcessInfo[] = [
      { pid: 1, parent: 0, age: 0, command: 'agent' },
      { pid: 10, parent: 1, age: 0, command: 'node /ext/mcp.cjs' }
    ];
    let processes = [...base];
    const tracker = subagentTracker(Date.now);
    const tasks: TaskView[] = [];
    const watch = taskWatch({
      pid: 1,
      interval: 50,
      list: async () => processes,
      emit: (task) => {
        tasks.push(task);
        tracker.heard('c1', taskEvent(task));
      }
    });

    tracker.heard('c1', toolEvent(commandTool()));
    tracker.heard('c1', toolEvent(commandTool({ status: ToolStatus.Done })));
    processes = [...base, { pid: 20, parent: 1, age: 0, command: 'sleep 30' }];
    watch.tool(commandTool({ status: ToolStatus.Done }));
    await vi.advanceTimersByTimeAsync(0);

    expect(tasks.map((task) => [task.id, task.state])).toEqual([['cmd-1', TaskState.Running]]);
    expect(tracker.commands()).toMatchObject([{ id: 'cmd-1', command: 'sleep 30', background: true }]);
    expect(tracker.commands().some((one) => one.command.includes('mcp'))).toBe(false);

    processes = [...base];
    await vi.advanceTimersByTimeAsync(50);

    expect(tasks.map((task) => [task.id, task.state])).toEqual([
      ['cmd-1', TaskState.Running],
      ['cmd-1', TaskState.Done]
    ]);
    expect(tracker.commands()).toEqual([]);
    watch.stop();
  });
});

describe('a command left running with an ampersand', () => {
  it('is listed while its real process lives, though the shell that started it is gone', async () => {
    const seconds = `2.${process.pid}`;
    const command = `cd / && nohup sleep ${seconds} > /dev/null 2>&1 & echo started`;
    const tasks: TaskView[] = [];
    const watch = taskWatch({ pid: process.pid, interval: 100, emit: (task) => void tasks.push(task) });

    watch.tool(commandTool({ command }));
    execFileSync('/bin/sh', ['-c', command], { stdio: 'ignore' });
    watch.tool(commandTool({ command, status: ToolStatus.Done }));

    await vi.waitFor(() => expect(tasks.map((task) => task.state)).toEqual([TaskState.Running]), { timeout: 1_500 });
    await vi.waitFor(() => expect(tasks.map((task) => task.state)).toEqual([TaskState.Running, TaskState.Done]), { timeout: 4_000 });
    watch.stop();
  });

  it('is not confused with the same command started earlier by someone else', async () => {
    const tasks: TaskView[] = [];
    const watch = taskWatch({ pid: 1_000, list: async () => [{ pid: 20, parent: 1, age: 900, command: 'sleep 30' }], emit: (task) => void tasks.push(task) });

    watch.tool(commandTool());
    watch.tool(commandTool({ status: ToolStatus.Done }));
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(tasks).toEqual([]);
    watch.stop();
  });
});

describe('the model switch', () => {
  it('is not blocked by a background task', async () => {
    const tracker = subagentTracker(() => 1_000);
    tracker.heard('c1', taskEvent({ id: 'cmd-1', kind: TaskKind.Command, title: 'sleep 30', status: 'sleep 30', command: 'sleep 30', state: TaskState.Running }));
    const changes: [string, string][] = [];
    const said: string[] = [];
    const switcher = modelSwitch({
      chats: () => [{ id: 'c1', agent: 'claude' }],
      configs: () => configs('sonnet'),
      moment: (id) => ({ busy: false, opening: false, draining: false, subagents: tracker.running(id) }),
      change: async (id, config, value) => (changes.push([config, value]), null),
      announce: () => undefined,
      said: (_id, text) => void said.push(text)
    });

    switcher.seen({ id: 'c1', agent: 'claude' });
    expect(switcher.view('c1').phase).toBe(Phase.Offered);
    switcher.click('c1');
    await switcher.idle('c1');

    expect(changes).toEqual([['model', 'sonnet-new']]);
    expect(said).toEqual(['Now on Sonnet 5.7']);

    tracker.heard('c1', toolEvent({ id: 'task-1', title: 'Audit', kind: 'think', status: ToolStatus.Running, diffs: [], subagent: 'Audit' }));
    expect(tracker.running('c1')).toBe(true);
  });
});
