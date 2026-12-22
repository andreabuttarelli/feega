import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { appClues, type AppClue } from '../welcome/app-clues';
import { execGit } from './review-link';

const BRANCHES = ['for-each-ref', '--sort=-committerdate', '--count=50', '--format=%(refname:short)', 'refs/heads', 'refs/remotes'];
const REMOTE = ['remote', 'get-url', 'origin'];

const textOf = (path: string): Promise<string> => readFile(path, 'utf8').catch(() => '');

const asked = (args: string[], cwd: string): Promise<string> => execGit(args, cwd).catch(() => '');

function packagesIn(text: string): string[] {
  try {
    const { dependencies = {}, devDependencies = {} } = JSON.parse(text) as { dependencies?: object; devDependencies?: object };

    return [...Object.keys(dependencies), ...Object.keys(devDependencies)];
  } catch {
    return [];
  }
}

export async function projectClues(root: string, workspace: string): Promise<AppClue[]> {
  const [manifest, docs, branches, remote] = await Promise.all([textOf(join(root, 'package.json')), textOf(join(workspace, 'README.md')), asked(BRANCHES, workspace), asked(REMOTE, workspace)]);

  return appClues({ packages: packagesIn(manifest), docs, branches: branches.split('\n').filter(Boolean), remote });
}
