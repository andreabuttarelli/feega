import { access, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { skillAt, SkillScope } from './skill-files';
import { PROPOSED_DIR } from './skill-paths';

const INSTALL_DIR = '.claude/skills';
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export type ProposedSkill = { name: string; description: string };

const safe = (name: string): string => {
  if (!SAFE_NAME.test(name)) {
    throw new Error(`invalid skill name ${name}`);
  }

  return name;
};

export const proposedSkills = async (root: string): Promise<ProposedSkill[]> => {
  const folders = await readdir(join(root, PROPOSED_DIR)).catch(() => []);
  const read = await Promise.all(folders.sort().map((folder) => skillAt(root, SkillScope.Project, PROPOSED_DIR, folder)));

  return read.flatMap((found, index) => (found ? [{ name: folders.sort()[index], description: found.description }] : []));
};

export const acceptProposal = async (root: string, name: string): Promise<void> => {
  const target = join(root, INSTALL_DIR, safe(name));
  if (await access(target).then(() => true, () => false)) {
    throw new Error(`skill ${name} already exists`);
  }

  await mkdir(join(root, INSTALL_DIR), { recursive: true });
  await rename(join(root, PROPOSED_DIR, name), target);
};

export const dismissProposal = async (root: string, name: string): Promise<void> => {
  await rm(join(root, PROPOSED_DIR, safe(name)), { recursive: true, force: true });
};
