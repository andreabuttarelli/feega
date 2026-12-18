import { AcpId } from '../acp-agents';
import type { McpServerSpec } from '../agent-session';
import { McpScope, McpTransport, type McpApprovals, type McpEntry } from './mcp-types';

export type McpRow = { name: string; transport: McpTransport; source: string; scope: McpScope; approved: boolean };

const FEEGA_SERVER = 'feega';

const READS_ITSELF: Partial<Record<AcpId, string[]>> = {
  [AcpId.Codex]: ['~/.codex/config.toml']
};

const approved = (entry: McpEntry, approvals: McpApprovals): boolean => {
  if (entry.scope !== McpScope.Project) {
    return !approvals.disabledUser.includes(entry.name);
  }

  return !approvals.disabled.includes(entry.name) && (approvals.all || approvals.enabled.includes(entry.name));
};

const keyOf = (entry: McpEntry): string => (entry.transport === McpTransport.Stdio ? `${entry.command} ${entry.args.join(' ')}` : entry.url);

const ORDER = [McpScope.Project, McpScope.Local, McpScope.User];

const nearestFirst = (entries: McpEntry[]): McpEntry[] => [...entries].sort((a, b) => ORDER.indexOf(a.scope) - ORDER.indexOf(b.scope));

const specOf = (entry: McpEntry): McpServerSpec =>
  entry.transport === McpTransport.Stdio ? { name: entry.name, command: entry.command, args: entry.args, env: entry.env } : { name: entry.name, type: entry.transport, url: entry.url, headers: entry.headers };

const passed = (agent: AcpId, entry: McpEntry): boolean => agent !== AcpId.Claude && !(READS_ITSELF[agent] ?? []).includes(entry.source);

export const planMcp = (agent: AcpId, entries: McpEntry[], approvals: McpApprovals): McpServerSpec[] => {
  const names = new Set<string>([FEEGA_SERVER]);
  const keys = new Set<string>();
  const out: McpServerSpec[] = [];

  for (const entry of nearestFirst(entries)) {
    if (!passed(agent, entry) || !approved(entry, approvals) || names.has(entry.name) || keys.has(keyOf(entry))) {
      continue;
    }
    names.add(entry.name);
    keys.add(keyOf(entry));
    out.push(specOf(entry));
  }

  return out;
};

export const listMcp = (entries: McpEntry[], approvals: McpApprovals): McpRow[] =>
  entries.map(({ name, transport, source, scope, ...rest }) => ({ name, transport, source, scope, approved: approved({ name, transport, source, scope, ...rest }, approvals) }));
