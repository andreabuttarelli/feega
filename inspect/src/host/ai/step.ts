import { AgentEventKind, ToolStatus, type AgentEvent } from './agent-session';

export type Writing = ReadonlySet<string>;

export const NOT_WRITING: Writing = new Set();

export const WRITE_KINDS = new Set(['edit', 'delete', 'move']);

const ENDED = new Set([ToolStatus.Done, ToolStatus.Failed]);

const STEP_EVENTS = new Set([AgentEventKind.Text, AgentEventKind.Thought, AgentEventKind.Tool]);

export const isStep = (event: AgentEvent): boolean => STEP_EVENTS.has(event.kind);

export const writing = (now: Writing, event: AgentEvent): Writing => {
  if (event.kind === AgentEventKind.Done || event.kind === AgentEventKind.Failed) {
    return NOT_WRITING;
  }
  if (event.kind !== AgentEventKind.Tool || !WRITE_KINDS.has(event.tool.kind)) {
    return now;
  }
  const next = new Set(now);
  ENDED.has(event.tool.status) ? next.delete(event.tool.id) : next.add(event.tool.id);

  return next;
};
