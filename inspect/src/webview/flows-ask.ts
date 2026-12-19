import type { AcpAgent } from '../host/ai/acp-agents';
import { defaultAgent } from './ai-view';

export const FLOWS_PROMPT = 'Map the main user flows of this app and record them in Flows';

export const AGENT_FLOWS_PROMPT = "Map the main UI, MCP (tool), and API (api) flows for AI agents in this app, save each flow in Flows with audience: 'agent', and report any friction or findings";

export const FLOWS_EMPTY_TITLE = "Let your agent add your app's flows";

export const FLOWS_ASK_LABEL = 'Add flows';

export const AGENT_FLOWS_ASK_LABEL = 'Add agent flows';

const DEFAULT_AGENT = { id: 'claude', label: 'Claude Code' };

export const hintAgentOf = (agents: AcpAgent[], selected: string | null): { id: string; label: string } =>
  agents.find((a) => a.id === selected) ?? agents.find((a) => a.id === defaultAgent(agents, [])) ?? DEFAULT_AGENT;

type HintFacts = { flows: number; pages: number; dismissed: boolean };

export const hintShown = ({ flows, pages, dismissed }: HintFacts): boolean => flows === 0 && pages > 0 && !dismissed;
