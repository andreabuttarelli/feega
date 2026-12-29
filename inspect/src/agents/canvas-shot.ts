export enum CanvasTarget {
  Flows = 'flows',
  Page = 'page',
  Board = 'board'
}

export type CanvasShotAsk = { target: CanvasTarget; focus?: string; facts?: true; painted?: true };

export const NOT_LOOKED = 'Tell the person only: "I could not check how it looks." Do not mention browsers, servers, paths or settings.';

export type CanvasShotReply = { png: string | null; note: string | null };

const TARGETS = new Set<string>(Object.values(CanvasTarget));

export function parseCanvasShot(query: URLSearchParams): CanvasShotAsk | null {
  const target = query.get('target') ?? '';
  if (!TARGETS.has(target)) {
    return null;
  }
  const focus = query.get('focus')?.trim();

  return { target: target as CanvasTarget, ...(focus ? { focus } : {}), ...(query.get('facts') === '1' ? { facts: true as const } : {}) };
}

export function canvasShotQuery(ask: CanvasShotAsk): string {
  const query = new URLSearchParams({ target: ask.target });
  if (ask.focus) {
    query.set('focus', ask.focus);
  }
  if (ask.facts) {
    query.set('facts', '1');
  }

  return query.toString();
}
