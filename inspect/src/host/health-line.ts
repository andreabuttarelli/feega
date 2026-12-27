import { basename } from 'node:path';

export const HEALTH_HOST_ENV = 'FEEGA_HEALTH_HOST';

export enum HealthEvent {
  HandlerFailed = 'host-handler-failed',
  Rejected = 'host-rejection',
  Crashed = 'host-crash',
  Stalled = 'host-stalled',
  Heavy = 'host-heavy',
  SocketClosed = 'host-socket-closed'
}

export type Health = { event: HealthEvent; data: unknown };

const PREFIX = 'feega-health ';
const FRAMES = 6;
const FRAME = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/;
const EVENTS = new Set<string>(Object.values(HealthEvent));

const frameOf = (line: string): string | null => {
  const found = FRAME.exec(line);

  return found ? `${found[1] ?? 'anonymous'} ${basename(found[2])}:${found[3]}:${found[4]}` : null;
};

export function traceOf(reason: unknown) {
  if (!(reason instanceof Error)) {
    return { name: typeof reason, at: [] };
  }
  const { code } = reason as NodeJS.ErrnoException;

  return { name: reason.name, ...(code ? { code } : {}), at: (reason.stack ?? '').split('\n').map(frameOf).filter((frame) => frame !== null).slice(0, FRAMES) };
}

export const healthLine = ({ event, data }: Health) => `${PREFIX}${JSON.stringify({ event, data })}`;

export function healthOf(line: string): Health | null {
  if (!line.startsWith(PREFIX)) {
    return null;
  }
  try {
    const health = JSON.parse(line.slice(PREFIX.length)) as Health;

    return EVENTS.has(health.event) ? health : null;
  } catch {
    return null;
  }
}
