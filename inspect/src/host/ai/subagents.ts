import { AgentEventKind, TaskKind, TaskState, ToolStatus, type AgentEvent, type TaskView, type ToolView } from './agent-session';

export const FOREGROUND_COMMAND_MS = 15_000;

export type SubagentView = { id: string; chat: string; name: string; startedAt: number; status: string; background?: boolean };

export type CommandView = { id: string; chat: string; title: string; command: string; startedAt: number; background?: boolean };

const STARTING = 'Starting';
const RECENT_COMMANDS_MAX = 100;

const ENDED = new Set([ToolStatus.Done, ToolStatus.Failed]);

export const firstLine = (text: string): string => text.split('\n')[0].trim();

export const commandTitle = (command: string, description?: string): string => description?.trim() || firstLine(command);

const keyOf = (chat: string, id: string): string => `${chat}\n${id}`;

const descriptionOf = (tool: ToolView): string | undefined => (typeof tool.input?.description === 'string' ? tool.input.description : undefined);

const isCommand = (tool: ToolView): boolean => tool.kind === 'execute' || (tool.command !== undefined && tool.command !== '');

type RecentCommand = { startedAt: number; title: string; command: string };

export function subagentTracker(now: () => number, onDue: () => void = () => undefined) {
  const table = new Map<string, SubagentView>();
  const commands = new Map<string, CommandView>();
  const recent = new Map<string, RecentCommand>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const due = (): number | null => {
    const current = now();
    let soonest: number | null = null;
    for (const row of commands.values()) {
      if (row.background) {
        continue;
      }
      const at = row.startedAt + FOREGROUND_COMMAND_MS;
      if (at > current) {
        soonest = soonest === null ? at : Math.min(soonest, at);
      }
    }

    return soonest;
  };

  const schedule = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const at = due();
    if (at === null) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      onDue();
      schedule();
    }, Math.max(0, at - now()));
    timer.unref?.();
  };

  const subagentCall = (chat: string, tool: ToolView, name: string): boolean => {
    const key = keyOf(chat, tool.id);
    const known = table.get(key);
    if (tool.background || known?.background) {
      const next: SubagentView = { id: tool.id, chat, name, startedAt: known?.startedAt ?? now(), status: known?.status ?? STARTING, background: true };
      const changed = !known || known.name !== next.name || known.status !== next.status || known.background !== true;
      table.set(key, next);

      return changed;
    }
    if (ENDED.has(tool.status)) {
      return table.delete(key);
    }
    const next: SubagentView = { id: tool.id, chat, name, startedAt: known?.startedAt ?? now(), status: known?.status ?? STARTING };
    table.set(key, next);

    return known === undefined;
  };

  const childCall = (chat: string, tool: ToolView, parent: string): boolean => {
    const owner = table.get(keyOf(chat, parent));
    if (!owner || owner.status === tool.title) {
      return false;
    }
    owner.status = tool.title;

    return true;
  };

  const commandCall = (chat: string, tool: ToolView): boolean => {
    const command = tool.command ?? tool.title;
    if (!command) {
      return false;
    }
    const key = keyOf(chat, tool.id);
    const known = commands.get(key);
    const background = tool.background === true || known?.background === true;
    const title = commandTitle(command, descriptionOf(tool));
    if (ENDED.has(tool.status) && !background) {
      const removed = commands.delete(key);
      const startedAt = known?.startedAt ?? now();
      recent.set(key, { startedAt, title, command });
      if (recent.size > RECENT_COMMANDS_MAX) {
        const oldest = recent.keys().next().value;
        oldest !== undefined && recent.delete(oldest);
      }
      schedule();

      return removed;
    }
    const next: CommandView = { id: tool.id, chat, title, command, startedAt: known?.startedAt ?? recent.get(key)?.startedAt ?? now(), ...(background && { background: true }) };
    const changed = !known || known.title !== next.title || known.command !== next.command || Boolean(known.background) !== Boolean(next.background);
    commands.set(key, next);
    schedule();

    return changed;
  };

  const taskHeard = (chat: string, task: TaskView): boolean => {
    const key = keyOf(chat, task.id);
    if (task.state !== TaskState.Running) {
      const removed = task.kind === TaskKind.Command ? commands.delete(key) : table.delete(key);
      recent.delete(key);
      schedule();

      return removed;
    }
    if (task.kind === TaskKind.Command) {
      const known = commands.get(key);
      const past = recent.get(key);
      const command = task.command ?? task.status;
      if (!command) {
        return false;
      }
      const title = task.title || commandTitle(command);
      const next: CommandView = { id: task.id, chat, title, command, startedAt: known?.startedAt ?? past?.startedAt ?? now(), background: true };
      const changed = !known || known.title !== next.title || known.command !== next.command || known.background !== true;
      commands.set(key, next);
      recent.delete(key);
      schedule();

      return changed;
    }
    const known = table.get(key);
    const next: SubagentView = { id: task.id, chat, name: task.title || known?.name || STARTING, startedAt: known?.startedAt ?? now(), status: task.status || known?.status || STARTING, background: true };
    const changed = !known || known.name !== next.name || known.status !== next.status || known.background !== true;
    table.set(key, next);

    return changed;
  };

  const endTurn = (chat: string): boolean => {
    const mine = [...table.entries()].filter(([key, one]) => one.chat === chat && !one.background);
    mine.forEach(([key]) => table.delete(key));
    const running = [...commands.entries()].filter(([key, one]) => one.chat === chat && !one.background);
    running.forEach(([key]) => commands.delete(key));
    schedule();

    return mine.length > 0 || running.length > 0;
  };

  const ended = (chat: string): boolean => {
    const mine = [...table.entries()].filter(([, one]) => one.chat === chat);
    mine.forEach(([key]) => table.delete(key));
    const running = [...commands.entries()].filter(([key, one]) => one.chat === chat);
    running.forEach(([key]) => commands.delete(key));
    [...recent.keys()].filter((key) => key.startsWith(`${chat}\n`)).forEach((key) => recent.delete(key));
    schedule();

    return mine.length > 0 || running.length > 0;
  };

  const heard = (chat: string, event: AgentEvent): boolean => {
    if (event.kind === AgentEventKind.Task) {
      return taskHeard(chat, event.task);
    }
    if (event.kind === AgentEventKind.Done) {
      return endTurn(chat);
    }
    if (event.kind === AgentEventKind.Failed) {
      return ended(chat);
    }
    if (event.kind !== AgentEventKind.Tool) {
      return false;
    }
    const { tool } = event;
    let changed = false;
    if (tool.subagent !== undefined) {
      changed = subagentCall(chat, tool, tool.subagent);
    } else if (tool.parent !== undefined && !ENDED.has(tool.status)) {
      changed = childCall(chat, tool, tool.parent) || changed;
    }
    if (isCommand(tool)) {
      changed = commandCall(chat, tool) || changed;
    }

    return changed;
  };

  const list = (): SubagentView[] => [...table.values()].sort((a, b) => a.startedAt - b.startedAt);

  const commandList = (): CommandView[] => {
    const current = now();

    return [...commands.values()].filter((one) => one.background || current - one.startedAt >= FOREGROUND_COMMAND_MS).sort((a, b) => a.startedAt - b.startedAt);
  };

  const active = (chat: string): boolean => [...table.values()].some((one) => one.chat === chat && one.background) || [...commands.values()].some((one) => one.chat === chat);

  return {
    heard,
    ended,
    running: (chat: string): boolean => [...table.values()].some((one) => one.chat === chat && !one.background),
    active,
    list,
    commands: commandList,
    due
  };
}

export type SubagentTracker = ReturnType<typeof subagentTracker>;
