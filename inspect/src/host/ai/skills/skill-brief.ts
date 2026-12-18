import { AcpId } from '../acp-agents';
import { SkillScope, type Skill } from './skill-files';
import { PROPOSED_DIR, SKILL_FILE } from './skill-paths';

type Native = { dirs: string[]; otherProjects: boolean };

const NATIVE: Partial<Record<AcpId, Native>> = {
  [AcpId.Claude]: { dirs: ['.claude/skills'], otherProjects: true },
  [AcpId.Codex]: { dirs: ['.codex/skills', '.agents/skills'], otherProjects: false }
};

const NONE: Native = { dirs: [], otherProjects: false };

const loadsItself = (native: Native, skill: Skill, cwdProject: string): boolean => {
  if (!native.dirs.includes(skill.dir)) {
    return false;
  }

  return skill.scope === SkillScope.User || native.otherProjects || skill.root === cwdProject;
};

export const loadsNatively = (agent: AcpId, skill: Skill, cwdProject: string): boolean => loadsItself(NATIVE[agent] ?? NONE, skill, cwdProject);

export const skillsFor = (agent: AcpId, skills: Skill[], cwdProject: string): Skill[] => {
  const native = NATIVE[agent] ?? NONE;
  const seen = new Set<string>();

  return skills.filter((skill) => {
    if (seen.has(skill.name)) {
      return false;
    }
    seen.add(skill.name);

    return !loadsItself(native, skill, cwdProject);
  });
};

const READ_TOOL = 'feega_skill_read';

const propose = `If a capability you need has no skill, you may draft one at ${PROPOSED_DIR}/<name>/${SKILL_FILE} (frontmatter with name and description, then the steps). Feega shows it to the user, who accepts or dismisses it. Never install a skill yourself and never fetch one from the internet.`;

const listed = (skills: Skill[]): string =>
  [`Available skills. Read one with the ${READ_TOOL} tool (by name) before following it:`, ...skills.map((s) => `- ${s.name}: ${s.description} (${s.path})`)].join('\n');

export const skillBrief = (skills: Skill[]): string => [skills.length ? listed(skills) : null, propose].filter((part) => part !== null).join('\n\n');
