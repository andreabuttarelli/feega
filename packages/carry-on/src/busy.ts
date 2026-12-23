import { existsSync } from 'node:fs';
import { join } from 'node:path';

const BUSY_MARKERS = ['index.lock', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG', 'rebase-merge', 'rebase-apply'];

export const gitBusy = (gitDir: string): boolean => BUSY_MARKERS.some((marker) => existsSync(join(gitDir, marker)));
