import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const SCRATCH = process.env.JOURNEY_DIR ?? '/Volumes/TOSHIBA EXT/feega-agents/journey';
export const LOGS = join(SCRATCH, 'logs');
export const SHOTS = join(SCRATCH, 'shots');
export const MIRRORS = join(SCRATCH, 'mirrors');
export const WORK = join(SCRATCH, 'work');
export const RELAY_DIR = join(SCRATCH, 'relay-prod');
export const VERCEL_OUTPUT = join(SCRATCH, 'vercel');
export const PRODUCTION_RELAY_COMMIT = '988982ce6';
export const MAIN_ENV_FILE = process.env.JOURNEY_ENV_FILE ?? [join(ROOT, '.env'), join(ROOT, '../../../.env')].find(existsSync) ?? join(ROOT, '.env');

export enum Port {
  App = 5601,
  Relay = 5602,
  World = 5603,
  RelayInspector = 5612,
  Storage = 59321
}

export const LOOPBACK = '127.0.0.1';

export const urlOf = (port: Port): string => `http://${LOOPBACK}:${port}`;

export const ensureDirs = (): void => [LOGS, SHOTS, MIRRORS, WORK].forEach((dir) => mkdirSync(dir, { recursive: true }));
