import { AcpId } from '../acp-agents';
import type { McpServerSpec } from '../agent-session';
import { McpScope, McpStatus, McpTransport, type McpApprovals, type McpEntry, type McpRow } from './mcp-types';

const FEEGA_SERVER = 'feega';

const READS_ITSELF: Partial<Record<AcpId, string[]>> = {
  [AcpId.Codex]: ['~/.codex/config.toml']
};

export const approved = (entry: McpEntry, approvals: McpApprovals): boolean => {
  if (entry.scope !== McpScope.Project) {
    return !approvals.disabledUser.includes(entry.name);
  }

  return !approvals.disabled.includes(entry.name) && (approvals.all || approvals.enabled.includes(entry.name));
};

const keyOf = (entry: McpEntry): string => (entry.transport === McpTransport.Stdio ? `${entry.command} ${entry.args.join(' ')}` : entry.url);

const ORDER = [McpScope.Project, McpScope.Local, McpScope.User];

export const nearestFirst = (entries: McpEntry[]): McpEntry[] => [...entries].sort((a, b) => ORDER.indexOf(a.scope) - ORDER.indexOf(b.scope));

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

const statusOf = (agent: AcpId, entry: McpEntry, approvals: McpApprovals): McpStatus => {
  const disabled = entry.scope === McpScope.Project ? approvals.disabled.includes(entry.name) : approvals.disabledUser.includes(entry.name);
  if (disabled) {
    return McpStatus.Disabled;
  }
  if (!approved(entry, approvals)) {
    return McpStatus.NeedsApproval;
  }

  return passed(agent, entry) ? McpStatus.Passed : McpStatus.ReadByAgent;
};

export const listMcp = (agent: AcpId, entries: McpEntry[], approvals: McpApprovals): McpRow[] =>
  entries.map((entry) => ({ name: entry.name, transport: entry.transport, source: entry.source, scope: entry.scope, status: statusOf(agent, entry, approvals) }));
