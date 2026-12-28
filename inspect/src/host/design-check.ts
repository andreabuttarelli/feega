import { turnFindings, type ChangedFile, type Finding } from '@feega/live-edit/turn-findings';
import { sourcesOf } from './agent-loop/design-brief';
import { driftExceptions } from './design-config';

const CHECKED_FILE = /\.(svelte|vue|astro|html|jsx|tsx|css)$/;

export async function designCheck(root: string, changes: ChangedFile[]): Promise<Finding[]> {
  const checked = changes.filter((change) => CHECKED_FILE.test(change.path));
  if (!checked.length) {
    return [];
  }
  const after = new Map((await sourcesOf(root)).map((file) => [file.path, file.text]));
  checked.forEach((change) => after.set(change.path, change.after));

  return turnFindings([...after].map(([path, text]) => ({ path, text })), checked, await driftExceptions(root));
}
