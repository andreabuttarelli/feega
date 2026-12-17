import { isAbsolute, relative } from 'node:path';
import type { AgentPoint } from '../../agents/agent-point';
import { AgentEventKind, type AgentEvent } from './agent-session';

const EDITING = 'editing';

export function toolPoint(agent: string, event: AgentEvent, root: string): AgentPoint | null {
  if (event.kind !== AgentEventKind.Tool) {
    return null;
  }
  const diff = event.tool.diffs[0];
  if (!diff) {
    return null;
  }

  return { agent, file: isAbsolute(diff.path) ? relative(root, diff.path) : diff.path, label: EDITING };
}
