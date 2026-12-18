import { McpStatus, type McpRow } from '../host/ai/mcp/mcp-types';

export const SEARCH_FROM = 10;

const USABLE: McpStatus[] = [McpStatus.Passed, McpStatus.ReadByAgent];

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export const skillsLine = (count: number) => (count === 0 ? 'No skills loaded' : `${plural(count, 'skill', 'skills')} loaded`);

export const mcpLine = (servers: McpRow[]) => {
  const count = servers.filter((server) => USABLE.includes(server.status)).length;

  return servers.length === 0 ? 'No MCPs imported' : `${plural(count, 'MCP', 'MCPs')} imported`;
};

export const mcpNote = (servers: McpRow[]) => {
  const waiting = servers.filter((server) => server.status === McpStatus.NeedsApproval).length;
  const off = servers.filter((server) => server.status === McpStatus.Disabled).length;

  return [waiting && `${waiting} need approval`, off && `${off} disabled`].filter(Boolean).join(', ');
};

export const matching = <Row extends { name: string }>(rows: Row[], query: string) => rows.filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()));
