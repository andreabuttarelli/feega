import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const RUNS_DIR_ENV = 'FEEGA_RUNS_DIR';

const SAFE_CHAT = /^[A-Za-z0-9_-]{1,64}$/;
const PIPE_PREFIX = '\\\\.\\pipe\\';
const DIR_HASH_CHARS = 8;

export type RunFiles = { chat: string; dir: string; socket: string; log: string; meta: string; spec: string };

export const runsDirOf = (env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string => env[RUNS_DIR_ENV] || join(home, '.feega', 'runs');

export const isChatId = (value: string): boolean => SAFE_CHAT.test(value);

const socketOf = (dir: string, chat: string, platform: NodeJS.Platform): string => {
  if (platform !== 'win32') {
    return join(dir, `${chat}.sock`);
  }

  return `${PIPE_PREFIX}feega-run-${createHash('sha1').update(dir).digest('hex').slice(0, DIR_HASH_CHARS)}-${chat}`;
};

export const filesOf = (dir: string, chat: string, platform: NodeJS.Platform = process.platform): RunFiles => {
  if (!isChatId(chat)) {
    throw new Error(`not a chat id: ${chat}`);
  }

  return { chat, dir, socket: socketOf(dir, chat, platform), log: join(dir, `${chat}.jsonl`), meta: join(dir, `${chat}.json`), spec: join(dir, `${chat}.spec.json`) };
};
