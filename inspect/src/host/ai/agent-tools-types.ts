import type { McpRow } from './mcp/mcp-types';

export enum SkillLoad {
  Itself = 'itself',
  Listed = 'listed'
}

export type SkillRow = { name: string; where: string; load: SkillLoad };

export type AgentTools = { agent: string; skills: SkillRow[]; mcp: McpRow[] };
