import { isAbsolute, relative } from 'node:path';
import type { TreeActivity } from '../../messages';
import { AgentEventKind, ToolStatus, type AgentEvent } from '../ai/agent-session';
import { routeOfFile } from '../page-route';

const WHAT_MAX = 80;
const OUTSIDE = /^\.\.(\/|$)/;

function fileOf(cwd: string, paths: string[]): string | null {
  for (const path of paths) {
    const file = isAbsolute(path) ? relative(cwd, path) : path;
    if (!OUTSIDE.test(file)) {
      return file;
    }
  }

  return null;
}

export function activityOf(chat: string, cwd: string, event: AgentEvent, at: number): TreeActivity | null {
  if (event.kind !== AgentEventKind.Tool) {
    return null;
  }

  const { tool } = event;
  const file = fileOf(cwd, [...tool.diffs.map((diff) => diff.path), ...(tool.paths ?? [])]);

  return { chat, path: cwd, what: tool.title.slice(0, WHAT_MAX), file, route: file && routeOfFile(file), at, done: tool.status === ToolStatus.Done };
}
