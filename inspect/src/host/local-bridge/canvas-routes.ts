import { parseCanvasShot, type CanvasShotAsk, type CanvasShotReply } from '../../agents/canvas-shot';

export type CanvasShotState = (ask: CanvasShotAsk) => Promise<CanvasShotReply>;

const BAD_TARGET = 'target must be flows or page.';

export const canvasRoutes = (shot: CanvasShotState): Record<string, (query: URLSearchParams) => Promise<unknown>> => ({
  '/canvas-shot': async (query) => {
    const ask = parseCanvasShot(query);

    return ask ? shot(ask) : { png: null, note: BAD_TARGET };
  }
});
