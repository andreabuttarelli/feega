import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { SETTINGS_DIR } from './settings-path';

const run = promisify(execFile);
const UNTRACKED = '??';

export async function settingsUntracked(root: string): Promise<boolean> {
  try {
    const { stdout } = await run('git', ['status', '--porcelain', '--untracked-files=all', '--', SETTINGS_DIR], { cwd: root });

    return stdout.split('\n').some((line) => line.startsWith(UNTRACKED));
  } catch {
    return false;
  }
}
