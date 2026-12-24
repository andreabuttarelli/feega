import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cloneForWrites, newGithubWorld, type GithubWorld } from './github-world';
import { MIRRORS, ROOT, WORK } from './paths';
import { TOOL_PATH } from './proc';

export const TEST_REPO = 'safdarjamal/vite-template-react';
export const TEST_BRANCH = 'main';

const fileOf = (repo: string): string => `${repo.replace('/', '__')}.git`;

function ensureMirror(repo: string): string {
  const mirror = join(MIRRORS, fileOf(repo));
  existsSync(mirror) || execFileSync('git', ['clone', '--bare', '--quiet', `https://github.com/${repo}.git`, mirror], { cwd: ROOT, env: { ...process.env, PATH: TOOL_PATH } });

  return mirror;
}

export async function githubWithRepo(repo: string): Promise<GithubWorld> {
  const world = newGithubWorld();
  const gitDir = await cloneForWrites(ensureMirror(repo), join(WORK, fileOf(repo)));
  world.repos.set(repo, { name: repo, visibility: 'public', gitDir });

  return world;
}
