import type { AcpAgent } from '../host/ai/acp-agents';
import { defaultAgent } from './ai-view';

export const FLOWS_PROMPT = 'Map the main user flows of this app and record them in Flows';

export const FLOWS_EMPTY_TITLE = "Let your agent add your app's flows";

export const FLOWS_ASK_LABEL = 'Add flows';

const DEFAULT_AGENT = { id: 'claude', label: 'Claude Code' };

export const hintAgentOf = (agents: AcpAgent[], selected: string | null): { id: string; label: string } =>
  agents.find((a) => a.id === selected) ?? agents.find((a) => a.id === defaultAgent(agents, [])) ?? DEFAULT_AGENT;

type HintFacts = { flows: number; pages: number; dismissed: boolean };

export const hintShown = ({ flows, pages, dismissed }: HintFacts): boolean => flows === 0 && pages > 0 && !dismissed;
