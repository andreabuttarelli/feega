import { AgentEventKind, ToolStatus, type AgentEvent, type ToolView } from './agent-session';

export type SubagentView = { id: string; chat: string; name: string; startedAt: number; status: string };

const STARTING = 'Starting';

const ENDED = new Set([ToolStatus.Done, ToolStatus.Failed]);

const keyOf = (chat: string, id: string): string => `${chat}\n${id}`;

export function subagentTracker(now: () => number) {
  const table = new Map<string, SubagentView>();

  const subagentCall = (chat: string, tool: ToolView, name: string): boolean => {
    const key = keyOf(chat, tool.id);
    if (ENDED.has(tool.status)) {
      return table.delete(key);
    }
    const known = table.get(key);
    table.set(key, { id: tool.id, chat, name, startedAt: known?.startedAt ?? now(), status: known?.status ?? STARTING });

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

  const ended = (chat: string): boolean => {
    const mine = [...table.entries()].filter(([, one]) => one.chat === chat);
    mine.forEach(([key]) => table.delete(key));

    return mine.length > 0;
  };

  return {
    heard(chat: string, event: AgentEvent): boolean {
      if (event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed) {
        return ended(chat);
      }
      if (event.kind !== AgentEventKind.Tool) {
        return false;
      }
      const { tool } = event;
      if (tool.subagent !== undefined) {
        return subagentCall(chat, tool, tool.subagent);
      }

      return tool.parent !== undefined && !ENDED.has(tool.status) ? childCall(chat, tool, tool.parent) : false;
    },

    ended,

    running: (chat: string): boolean => [...table.values()].some((one) => one.chat === chat),

    list: (): SubagentView[] => [...table.values()].sort((a, b) => a.startedAt - b.startedAt)
  };
}

export type SubagentTracker = ReturnType<typeof subagentTracker>;
