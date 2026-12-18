import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isRepoSource, watchedBases } from '../../agents/agent-import/registry';
import { Scope } from '../../agents/agent-import/found';
import { watchFeega } from '../feega-watch';

export type Disposable = { dispose: () => void };

export function watchAgentSources(root: string, home: string, changed: () => void): Disposable {
  const repo = watchFeega(isRepoSource)(root, changed);
  const user = watchedBases(Scope.User)
    .map((base) => join(home, base))
    .filter((dir) => existsSync(dir))
    .map((dir) => watchFeega(() => true)(dir, changed));
  const all = [repo, ...user];

  return { dispose: () => all.forEach((each) => each.dispose()) };
}
