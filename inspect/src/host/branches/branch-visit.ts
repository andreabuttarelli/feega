import { realpath } from 'node:fs/promises';
import { BranchOutcome } from '../../messages';
import type { GitRun } from '../git-panel';
import { within } from '../parallel/chat-match';
import { parseTrees } from '../parallel/tree-parse';
import type { Outcome } from './git-branches';

export type VisitPorts = {
  git: GitRun;
  inProject: () => boolean;
  working: () => string[];
  dirty: () => Promise<number>;
  switchHere: (branch: string) => Promise<Outcome | undefined>;
  copy: ((branch: string) => Promise<string>) | null;
  open: (path: string) => Promise<unknown>;
};

const canon = (path: string) => realpath(path).catch(() => path);

export function branchVisit(ports: VisitPorts) {
  const { git } = ports;

  async function agentHere(): Promise<boolean> {
    const top = await canon((await git(['rev-parse', '--show-toplevel'])).out.trim());
    const dirs = await Promise.all(ports.working().map(canon));

    return dirs.some((dir) => within(dir, top));
  }

  const opened = async (path: string, branch: string): Promise<Outcome> => {
    await ports.open(path);

    return { outcome: BranchOutcome.Done, text: `Looking at ${branch}.` };
  };

  return async function visit(branch: string): Promise<Outcome | undefined> {
    if ((await git(['rev-parse', '-q', '--verify', `refs/heads/${branch}`])).code !== 0) {
      return { outcome: BranchOutcome.Failed, text: `No branch named ${branch}.` };
    }

    const held = parseTrees((await git(['worktree', 'list', '--porcelain'])).out).find((tree) => tree.branch === branch && !tree.prunable);
    if (held) {
      return opened(held.path, branch);
    }

    if (ports.inProject() && (await ports.dirty()) === 0 && !(await agentHere())) {
      return ports.switchHere(branch);
    }

    if (!ports.copy) {
      return { outcome: BranchOutcome.Failed, text: `${branch} cannot open next to this folder here.` };
    }

    return opened(await ports.copy(branch), branch);
  };
}
