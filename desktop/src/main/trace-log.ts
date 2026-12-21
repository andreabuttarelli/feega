import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const TRACE_CATEGORIES = ['cc', 'viz', 'gpu', 'disabled-by-default-cc.debug', 'disabled-by-default-memory-infra'];

export const layerBordersWanted = (env: Record<string, string | undefined>) => env.FEEGA_LAYER_BORDERS === '1';

export const traceFileName = (at: Date) => `feega-trace-${at.toISOString().slice(0, 19).replace(/:/g, '-')}.json`;

export const logDir = () => join(homedir(), 'Library', 'Logs', 'Feega');

export const diagnosticsLog = (dir: string, now: () => Date = () => new Date()) => {
  mkdirSync(dir, { recursive: true });
  return (event: string, data: unknown) => appendFileSync(join(dir, 'diagnostics.log'), `${now().toISOString()} ${event} ${JSON.stringify(data)}\n`);
};
