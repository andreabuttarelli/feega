import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { feegaHome } from './feega-home';

const CACHE_DIR = 'feega';
const STATE_KEY_LENGTH = 16;

export const cacheRoot = (env: NodeJS.ProcessEnv) => join(env.XDG_CACHE_HOME || join(feegaHome(env), '.cache'), CACHE_DIR);

export const stateDirFor = (root: string, env: NodeJS.ProcessEnv = process.env) => {
  const key = createHash('sha256').update(root).digest('hex').slice(0, STATE_KEY_LENGTH);

  return join(cacheRoot(env), key);
};
