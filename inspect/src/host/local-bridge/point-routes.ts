import { parsePoint, type AgentPoint } from '../../agents/agent-point';

export type PointState = { agentOf: (chat: string) => Promise<string | null>; show: (point: AgentPoint) => void };

const NO_AGENT = 'Say which agent is pointing: pass agent, or call it from a Feega agent chat.';

export const pointRoutes = (state: PointState): Record<string, (query: URLSearchParams) => Promise<unknown>> => ({
  '/point': async (query) => {
    const chat = query.get('chat');
    const point = parsePoint(query, chat ? await state.agentOf(chat) : null);
    if (!point) {
      return { ok: false, error: NO_AGENT };
    }
    state.show(point);

    return { ok: true };
  }
});
