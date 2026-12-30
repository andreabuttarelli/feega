import { createHash } from 'node:crypto';
import { basename, dirname } from 'node:path';

export const HOME_DIR = '.feega-worktrees';

const PEEK_PREFIX = 'peek-';
const BRANCH_PREFIX = 'branch-';
const ID_LENGTH = 10;

const hashOf = (branch: string): string => createHash('sha1').update(branch).digest('hex').slice(0, ID_LENGTH);

export const peekIdOf = (branch: string): string => `${PEEK_PREFIX}${hashOf(branch)}`;

export const branchIdOf = (branch: string, attempt: number): string => `${BRANCH_PREFIX}${hashOf(branch)}${attempt ? `-${attempt}` : ''}`;

export const isPeekPath = (path: string): boolean => basename(dirname(path)) === HOME_DIR && basename(path).startsWith(PEEK_PREFIX);
