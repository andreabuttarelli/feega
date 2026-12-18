import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SKILL_DIRS, SKILL_FILE } from './skill-paths';

export enum SkillScope {
  User = 'user',
  Project = 'project'
}

export type Skill = { name: string; description: string; scope: SkillScope; dir: string; root: string; path: string };

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

const unquoted = (value: string): string => value.trim().replace(/^(["'])(.*)\1$/, '$2');

const fieldOf = (head: string, key: string): string => {
  const line = head.split(/\r?\n/).find((row) => row.startsWith(`${key}:`));

  return line ? unquoted(line.slice(key.length + 1)) : '';
};

export const skillAt = async (root: string, scope: SkillScope, dir: string, folder: string): Promise<Skill | null> => {
  const path = join(root, dir, folder, SKILL_FILE);
  const text = await readFile(path, 'utf8').catch(() => null);
  if (text === null) {
    return null;
  }

  const head = FRONTMATTER.exec(text)?.[1] ?? '';

  return { name: fieldOf(head, 'name') || folder, description: fieldOf(head, 'description'), scope, dir, root, path };
};

const inDir = async (root: string, scope: SkillScope, dir: string): Promise<Skill[]> => {
  const folders = await readdir(join(root, dir)).catch(() => []);
  const read = await Promise.all(folders.sort().map((folder) => skillAt(root, scope, dir, folder)));

  return read.filter((skill): skill is Skill => skill !== null);
};

export const skillsOf = async (root: string, scope: SkillScope): Promise<Skill[]> => (await Promise.all(SKILL_DIRS.map((dir) => inDir(root, scope, dir)))).flat();
