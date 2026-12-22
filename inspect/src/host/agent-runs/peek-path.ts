import { createHash } from 'node:crypto';
import { basename, dirname } from 'node:path';

export const HOME_DIR = '.feega-worktrees';

const PEEK_PREFIX = 'peek-';
const ID_LENGTH = 10;

export const peekIdOf = (branch: string): string => `${PEEK_PREFIX}${createHash('sha1').update(branch).digest('hex').slice(0, ID_LENGTH)}`;

export const isPeekPath = (path: string): boolean => basename(dirname(path)) === HOME_DIR && basename(path).startsWith(PEEK_PREFIX);
