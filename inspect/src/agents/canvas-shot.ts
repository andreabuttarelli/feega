export enum CanvasTarget {
  Flows = 'flows',
  Page = 'page',
  Board = 'board'
}

export type CanvasShotAsk = { target: CanvasTarget; focus?: string };

export type CanvasShotReply = { png: string | null; note: string | null };

const TARGETS = new Set<string>(Object.values(CanvasTarget));

export function parseCanvasShot(query: URLSearchParams): CanvasShotAsk | null {
  const target = query.get('target') ?? '';
  if (!TARGETS.has(target)) {
    return null;
  }
  const focus = query.get('focus')?.trim();

  return { target: target as CanvasTarget, ...(focus ? { focus } : {}) };
}

export function canvasShotQuery(ask: CanvasShotAsk): string {
  const query = new URLSearchParams({ target: ask.target });
  if (ask.focus) {
    query.set('focus', ask.focus);
  }

  return query.toString();
}
