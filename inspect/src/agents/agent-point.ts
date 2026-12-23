import { placeFrom, type Place } from './agent-place-kind';

export type AgentPoint = { agent: string; place?: Place; id?: string; item?: string; area?: string; route?: string; selector?: string; file?: string; line?: number; label?: string };

export const LABEL_MAX = 40;

const SOURCE_ATTR = 'data-feega-src';

const text = (value: string | null): string | undefined => (value && value.trim() ? value.trim() : undefined);

export function parsePoint(query: URLSearchParams, agent: string | null): AgentPoint | null {
  const who = text(query.get('agent')) ?? agent;
  if (!who) {
    return null;
  }
  const line = Number(query.get('line'));
  const place = placeFrom(query.get('place'));

  return {
    agent: who,
    ...(place && { place, id: text(query.get('id')), item: text(query.get('item')), area: text(query.get('area')) }),
    route: text(query.get('route')),
    selector: text(query.get('selector')),
    file: text(query.get('file')),
    line: Number.isInteger(line) && line > 0 ? line : undefined,
    label: text(query.get('label'))?.slice(0, LABEL_MAX)
  };
}

export function targetSelector(point: AgentPoint): string | null {
  if (point.selector) {
    return point.selector;
  }
  if (!point.file) {
    return null;
  }

  return `[${SOURCE_ATTR}^=${JSON.stringify(`${point.file}:${point.line ? `${point.line}:` : ''}`)}]`;
}

export function pointQuery(point: Partial<AgentPoint>, chat?: string): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...point, chat })) {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  }

  return query.toString();
}
