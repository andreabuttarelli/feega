import { descendantsOf, orphansSince, processList, type ProcessInfo } from '../process-tree';
import { TaskKind, TaskState, ToolStatus, type TaskView, type ToolView } from './agent-session';
import { commandTitle, firstLine } from './subagents';

const POLL_MS = 2000;
const SPAWN_SLACK_S = 2;
const COMMAND_SPLIT = /&&|\|\||[;|&\n]/;
const REDIRECTION = /\d*>&\d|&?\d*>{1,2}\s*[^\s&;|]+|<\s*[^\s&;|]+/g;
const LAUNCHER = /^(?:nohup|exec|time)\s+|^(?:\w+=\S*\s+)+/;
const ENDED = new Set([ToolStatus.Done, ToolStatus.Failed]);

export type TaskWatchDeps = {
  pid: number;
  emit: (task: TaskView) => void;
  list?: () => Promise<ProcessInfo[]>;
  interval?: number;
};

type PendingTask = { id: string; command: string; title: string; background: boolean; since: number };

type LiveTask = Omit<PendingTask, 'background'>;

const normalize = (text: string): string => text.replace(/\s+/g, ' ').trim();

const partsOf = (command: string): string[] => command.replace(REDIRECTION, ' ').split(COMMAND_SPLIT).map((part) => normalize(part).replace(LAUNCHER, '').replace(/["']/g, '')).filter(Boolean);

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
  const started = new Map<string, number>();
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
    const candidates = ({ since }: LiveTask) => [...descendants, ...orphansSince(processes, (Date.now() - since) / 1000 + SPAWN_SLACK_S)];
    for (const task of [...live.values()]) {
      const found = firstMatching(task.command, candidates(task), used);
      if (found) {
        used.add(found.pid);
        continue;
      }
      live.delete(task.id);
      end(task);
    }
    for (const task of [...pending.values()]) {
      const found = firstMatching(task.command, candidates(task), used);
      pending.delete(task.id);
      if (!found) {
        task.background && end(task);
        continue;
      }
      used.add(found.pid);
      live.set(task.id, { id: task.id, command: task.command, title: task.title, since: task.since });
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
      if (stopped) {
        return;
      }
      const since = started.get(tool.id) ?? Date.now();
      if (!ENDED.has(tool.status)) {
        started.set(tool.id, since);
        return;
      }
      started.delete(tool.id);
      const command = tool.command ?? (tool.kind === 'execute' ? tool.title : undefined);
      if (!command || live.has(tool.id) || pending.has(tool.id)) {
        return;
      }
      pending.set(tool.id, { id: tool.id, command, title: titleOf(tool, command), background: tool.background === true, since });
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
      started.clear();
    }
  };
}

export type TaskWatch = ReturnType<typeof taskWatch>;
