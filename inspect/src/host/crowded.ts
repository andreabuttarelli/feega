import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const PERSONAL = ['Desktop', 'Documents', 'Downloads', 'Library', 'Movies', 'Music', 'Pictures', 'Videos', 'OneDrive'];

export function isCrowded(dir: string, home = homedir()): boolean {
  const at = resolve(dir);

  return at === dirname(at) || at === resolve(home) || at === dirname(resolve(home)) || PERSONAL.some((name) => at === join(resolve(home), name));
}
