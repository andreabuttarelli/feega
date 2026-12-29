import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gitAt, type Git } from '../../../../packages/carry-on/src/git';
import { FEEGA_DIR, FEEGA_ON_MACHINE } from '../../../../packages/carry-on/src/project-paths';
import { snapshotOf } from '../../../../packages/carry-on/src/snapshot';
import { MCP_FILES } from '../ai/mcp/mcp-paths';
import { PROPOSED_DIR, SKILL_DIRS } from '../ai/skills/skill-paths';

const UNSAVED_REFS = 'refs/feega/unsaved/';
const MESSAGE = 'Unsaved changes when the agent started';
const NESTED_REPO = '/';
const SHARED_WITH_PROJECT = [...SKILL_DIRS, ...MCP_FILES, PROPOSED_DIR, ...FEEGA_ON_MACHINE.map((name) => `${FEEGA_DIR}/${name}`)];

export const UNSAVED_REFS_GLOB = `${UNSAVED_REFS}*`;

export const unsavedRefOf = (branch: string) => `${UNSAVED_REFS}${branch}`;

const anywhere = (path: string) => [`:(exclude,glob)**/${path}`, `:(exclude,glob)**/${path}/**`];

async function nestedRepos(git: Git): Promise<string[]> {
  const others = (await git(['ls-files', '-z', '--others', '--exclude-standard'])).split('\0');

  return others.filter((path) => path.endsWith(NESTED_REPO)).map((path) => `:(exclude,literal)${path.slice(0, -NESTED_REPO.length)}`);
}

function loudAdd(git: Git): { git: Git; check: () => void } {
  let failure: unknown = null;
  const watched: Git = (args, options) =>
    git(args, options).catch((error) => {
      failure ??= args[0] === 'add' ? error : null;
      throw error;
    });

  return {
    git: watched,
    check: () => {
      if (failure) {
        throw failure;
      }
    }
  };
}

export async function unsavedBase(root: string): Promise<string> {
  const top = (await gitAt(root)(['rev-parse', '--show-toplevel'])).trim();
  const { git, check } = loudAdd(gitAt(top));
  const head = (await git(['rev-parse', 'HEAD'])).trim();
  const previousTree = (await git(['rev-parse', 'HEAD^{tree}'])).trim();
  const own = resolve(top, (await git(['rev-parse', '--git-path', 'index'])).trim());
  const dir = await mkdtemp(join(tmpdir(), 'feega-unsaved-'));
  const index = join(dir, 'index');

  try {
    await copyFile(own, index).catch(() => undefined);
    const leaveOut = [...SHARED_WITH_PROJECT.flatMap(anywhere), ...(await nestedRepos(git))];
    const { commit } = await snapshotOf(git, { previousTree, index, message: MESSAGE, leaveOut });
    check();

    return commit ?? head;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
