import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gitAt, type Git } from '../../../../packages/carry-on/src/git';
import { FEEGA_DIR, FEEGA_ON_MACHINE, pathspecList } from '../../../../packages/carry-on/src/project-paths';
import { reasonOfName } from '../../../../packages/carry-on/src/secrets';
import { snapshotOf } from '../../../../packages/carry-on/src/snapshot';
import type { OpenAgent } from '../ai/agent-session';
import { MCP_FILES } from '../ai/mcp/mcp-paths';
import { PROPOSED_DIR, SKILL_DIRS } from '../ai/skills/skill-paths';

const UNSAVED_REFS = 'refs/feega/unsaved/';
export const UNSAVED_TITLE = 'Unsaved changes when the agent started';
const NESTED_REPO = '/';
const NAMED_AT_MOST = 20;
const NUL = '\0';
const BLOCKED_ADDRESS = 'unsaved-changes-stay-on-this-computer://';
const EVERY_ADDRESS = '';
const IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'noreply@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'noreply@feega.app' };
const SHARED_WITH_PROJECT = [...SKILL_DIRS, ...MCP_FILES, PROPOSED_DIR, ...FEEGA_ON_MACHINE.map((name) => `${FEEGA_DIR}/${name}`)];

export const UNSAVED_REFS_GLOB = `${UNSAVED_REFS}*`;

export const unsavedRefOf = (branch: string) => `${UNSAVED_REFS}${branch}`;

const names = (out: string) => out.split(NUL).filter(Boolean);

const anywhere = (path: string) => [`:(exclude,glob)**/${path}`, `:(exclude,glob)**/${path}/**`];

const LEFT_OUT = SHARED_WITH_PROJECT.flatMap(anywhere);

const topOf = async (dir: string) => (await gitAt(dir)(['rev-parse', '--show-toplevel'])).trim();

const nestedRepos = async (git: Git) => names(await git(['ls-files', '-z', '--others', '--exclude-standard'])).filter((path) => path.endsWith(NESTED_REPO)).map((path) => `:(exclude,literal)${path.slice(0, -NESTED_REPO.length)}`);

const readingWhatItCan =
  (git: Git): Git =>
  (args, options) =>
    git(args[0] === 'add' ? ['add', '--ignore-errors', ...args.slice(1)] : args, options);

export async function withIndex<T>(work: (index: string, dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'feega-unsaved-'));
  try {
    return await work(join(dir, 'index'), dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function unsavedBase(root: string): Promise<string> {
  const git = gitAt(await topOf(root));
  const head = (await git(['rev-parse', 'HEAD'])).trim();
  const own = resolve(await topOf(root), (await git(['rev-parse', '--git-path', 'index'])).trim());

  return withIndex(async (index) => {
    const env = { GIT_INDEX_FILE: index };
    await copyFile(own, index).catch(() => undefined);
    await git(['reset', '-q', '--', '.'], { env });

    const leaveOut = [...LEFT_OUT, ...(await nestedRepos(git))];
    const { tree } = await snapshotOf(readingWhatItCan(git), { previousTree: null, index, leaveOut });
    const mine = ['--', '.', ...pathspecList(), ...leaveOut];
    const changed = names(await git(['diff-files', '-z', '--name-only', '--ignore-submodules', ...mine], { env }));
    const untracked = names(await git(['ls-files', '-z', '--others', '--exclude-standard', ...mine], { env }));
    const missing = [...new Set([...changed, ...untracked])];
    if (missing.length === 0 && tree === (await git(['rev-parse', 'HEAD^{tree}'])).trim()) {
      return head;
    }

    return (await git(['commit-tree', tree, '-p', head, '-m', UNSAVED_TITLE, '-m', missing.join('\n')], { env: IDENTITY })).trim();
  });
}

const markOf = async (copy: string): Promise<string | null> => (await gitAt(copy)(['for-each-ref', '--merged', 'HEAD', '--format=%(objectname)', UNSAVED_REFS])).split('\n')[0] || null;

export async function missingIn(root: string, copy: string): Promise<string[]> {
  const mark = await markOf(copy);
  const noted = mark ? (await gitAt(copy)(['show', '-s', '--format=%b', mark])).split('\n').filter(Boolean) : [];
  const ignored = names(await gitAt(await topOf(root))(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory']));

  return [...new Set([...noted, ...ignored.filter((path) => reasonOfName(path) !== null)])];
}

export async function missingNote(root: string, copy: string): Promise<string | null> {
  const missing = await missingIn(root, copy).catch((): string[] => []);
  const more = missing.length - NAMED_AT_MOST;

  return missing.length ? `You work in a copy of the project. These files exist in the project but are not in your copy: ${missing.slice(0, NAMED_AT_MOST).join(', ')}${more > 0 ? ` and ${more} more` : ''}. Their absence is not a bug.` : null;
}

export async function shellEnvOf(copy: string, branch: string): Promise<Record<string, string>> {
  if (!(await gitAt(copy)(['for-each-ref', unsavedRefOf(branch)])).trim()) {
    return {};
  }

  const remotes = names(await gitAt(copy)(['config', '--get-regexp', '-z', '^remote\\..*\\.(push)?url$']).catch(() => '')).map((row) => row.split('\n'));
  const blocked = [['pushInsteadOf', EVERY_ADDRESS], ...remotes.map(([key, address]) => [key.endsWith('.pushurl') ? 'insteadOf' : 'pushInsteadOf', address])];

  return Object.fromEntries([['GIT_CONFIG_COUNT', String(blocked.length)], ...blocked.flatMap(([rule, address], at) => [[`GIT_CONFIG_KEY_${at}`, `url.${BLOCKED_ADDRESS}.${rule}`], [`GIT_CONFIG_VALUE_${at}`, address]])]);
}

export const keptLocal =
  (open: OpenAgent, branchOf: (chat: string) => string | null): OpenAgent =>
  async (launch, deps) => {
    const branch = branchOf(deps.chat);

    return open(branch ? { ...launch, env: { ...launch.env, ...(await shellEnvOf(deps.cwd, branch)) } } : launch, deps);
  };
