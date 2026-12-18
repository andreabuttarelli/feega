import type { AgentSave } from '../flow-agent';

export type FlowState = { save: (raw: unknown) => Promise<AgentSave> };

export const flowRoutes = (state: FlowState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/flow/save': (_query, body) => state.save(body)
});
