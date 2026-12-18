import { readFile } from 'node:fs/promises';
import type { AcpId } from '../acp-agents';
import { skillBrief, skillsFor } from './skill-brief';
import { SkillScope, skillsOf, type Skill } from './skill-files';

export const allSkills = async (home: string, projects: string[]): Promise<Skill[]> => {
  const user = await skillsOf(home, SkillScope.User);
  const own = await Promise.all(projects.map((project) => skillsOf(project, SkillScope.Project)));

  return [...user, ...own.flat()];
};

export const briefFor = async (agent: AcpId, home: string, projects: string[]): Promise<string> => skillBrief(skillsFor(agent, await allSkills(home, projects), projects[0]));

export const readSkill = async (name: string, home: string, projects: string[]): Promise<string | null> => {
  const found = (await allSkills(home, projects)).find((skill) => skill.name === name);

  return found ? readFile(found.path, 'utf8') : null;
};
