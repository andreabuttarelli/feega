import { FEEGA_DIR } from '../../../../packages/carry-on/src/project-paths';
import type { AgentVersion } from '../../agent-version';
import type { GitRun } from '../git-panel';
import { parseStatus } from '../git-status';

const STATUS_ARGS = ['-c', 'core.quotepath=off', '-c', 'status.relativePaths=false', 'status', '--porcelain=v2', '-z', '--branch', '--untracked-files=all'];
const COMMIT_ARGS = ['rev-parse', '--short', 'HEAD'];

const ofApp = (path: string): boolean => !path.split('/').includes(FEEGA_DIR);

type Ports = { run: GitRun; folder: () => string };

export function branchVersion({ run, folder }: Ports) {
  let asked = 0;

  const read = async (): Promise<AgentVersion | null> => {
    const at = folder();
    const [status, commit] = await Promise.all([run(STATUS_ARGS), run(COMMIT_ARGS)]);
    if (at !== folder()) {
      return read();
    }
    if (status.code !== 0 || commit.code !== 0) {
      return null;
    }
    const parsed = parseStatus(status.out);
    const short = commit.out.trim();
    if (!short) {
      return null;
    }

    return { branch: parsed.branch, folder: at, commit: short, unsaved: parsed.paths.some(ofApp) };
  };

  const latest = async (): Promise<AgentVersion | null | undefined> => {
    const mine = ++asked;
    const version = await read();

    return mine === asked ? version : undefined;
  };

  return { read, latest };
}

export type BranchVersion = ReturnType<typeof branchVersion>;
