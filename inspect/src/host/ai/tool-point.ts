import { isAbsolute, relative } from 'node:path';
import { placeOfFile } from '../../agents/agent-place-kind';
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

  const file = isAbsolute(diff.path) ? relative(root, diff.path) : diff.path;
  const kept = placeOfFile(file);

  return kept ? { agent, ...kept, label: EDITING } : { agent, file, label: EDITING };
}
