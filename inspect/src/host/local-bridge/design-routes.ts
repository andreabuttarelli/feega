import type { DesignOp, DesignReply, DesignRequest } from '../design-data/host';

export type DesignState = { run: (op: DesignOp, request: DesignRequest) => Promise<DesignReply> };

export const designRoutes = (state: DesignState): Record<string, (query: URLSearchParams, body: unknown) => Promise<unknown>> => ({
  '/designs': (query, body) => state.run(query.get('op') as DesignOp, (body ?? {}) as DesignRequest)
});
