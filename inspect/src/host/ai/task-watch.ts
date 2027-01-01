import { descendantsOf, processList, type ProcessInfo } from '../process-tree';
import { TaskKind, TaskState, ToolStatus, type TaskView, type ToolView } from './agent-session';
import { commandTitle, firstLine } from './subagents';

const POLL_MS = 2000;
const COMMAND_SPLIT = /&&|\|\||;|\|/;
const ENDED = new Set([ToolStatus.Done, ToolStatus.Failed]);

export type TaskWatchDeps = {
  pid: number;
  emit: (task: TaskView) => void;
  list?: () => Promise<ProcessInfo[]>;
  interval?: number;
};

type PendingTask = { id: string; command: string; title: string; background: boolean };

type LiveTask = { id: string; command: string; title: string };

const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();

const partsOf = (command: string): string[] => normalize(command).split(COMMAND_SPLIT).map((part) => part.trim()).filter(Boolean);

const matches = (command: string, line: string): boolean => {
  const wanted = partsOf(command);
  const seen = normalize(line);

  return wanted.some((part) => seen.includes(part));
};

const firstMatching = (command: string, processes: ProcessInfo[], used: Set<number>): ProcessInfo | undefined => processes.find((one) => !used.has(one.pid) && matches(command, one.command));

const titleOf = (tool: ToolView, command: string): string => {
  const description = tool.input?.description;

  return commandTitle(command, typeof description === 'string' ? description : undefined);
};

export function taskWatch({ pid, emit, list = processList, interval = POLL_MS }: TaskWatchDeps) {
  const pending = new Map<string, PendingTask>();
  const live = new Map<string, LiveTask>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let busy = false;
  let again = false;
  let stopped = false;

  const end = (task: LiveTask | PendingTask) => {
    emit({ id: task.id, kind: TaskKind.Command, title: task.title, status: firstLine(task.command), command: task.command, state: TaskState.Done });
  };

  const check = async () => {
    const processes = await list();
    if (stopped) {
      return;
    }
    const descendants = descendantsOf(processes, pid);
    const used = new Set<number>();
    for (const task of [...live.values()]) {
      const found = firstMatching(task.command, descendants, used);
      if (found) {
        used.add(found.pid);
        continue;
      }
      live.delete(task.id);
      end(task);
    }
    for (const task of [...pending.values()]) {
      const found = firstMatching(task.command, descendants, used);
      pending.delete(task.id);
      if (!found) {
        task.background && end(task);
        continue;
      }
      used.add(found.pid);
      live.set(task.id, { id: task.id, command: task.command, title: task.title });
      emit({ id: task.id, kind: TaskKind.Command, title: task.title, status: firstLine(task.command), command: task.command, state: TaskState.Running });
    }
  };

  const schedule = () => {
    if (stopped || timer || busy || (!pending.size && !live.size)) {
      return;
    }
    const delay = pending.size > 0 && live.size === 0 ? 0 : interval;
    timer = setTimeout(() => {
      timer = null;
      void poll();
    }, delay);
    timer.unref?.();
  };

  const poll = async () => {
    if (stopped) {
      return;
    }
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      await check();
    } finally {
      busy = false;
      if (again) {
        again = false;
        void poll();
      } else {
        schedule();
      }
    }
  };

  return {
    tool(tool: ToolView) {
      if (stopped || !ENDED.has(tool.status)) {
        return;
      }
      const command = tool.command ?? (tool.kind === 'execute' ? tool.title : undefined);
      if (!command || live.has(tool.id) || pending.has(tool.id)) {
        return;
      }
      pending.set(tool.id, { id: tool.id, command, title: titleOf(tool, command), background: tool.background === true });
      void poll();
    },
    stop() {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      pending.clear();
      live.clear();
    }
  };
}

export type TaskWatch = ReturnType<typeof taskWatch>;
