import { describe, expect, it } from 'vitest';
import { AcpId } from '../acp-agents';
import { skillBrief, skillsFor } from './skill-brief';
import { SkillScope, type Skill } from './skill-files';

const skill = (name: string, dir: string, scope: SkillScope, root: string): Skill => ({ name, description: `${name} desc`, scope, dir, root, path: `${root}/${dir}/${name}/SKILL.md` });

const HOME = '/home/u';
const APP = '/work/app';
const LANDING = '/work/landing';

const all: Skill[] = [
  skill('mine', '.claude/skills', SkillScope.User, HOME),
  skill('app-claude', '.claude/skills', SkillScope.Project, APP),
  skill('app-codex', '.codex/skills', SkillScope.Project, APP),
  skill('landing-claude', '.claude/skills', SkillScope.Project, LANDING),
  skill('landing-codex', '.agents/skills', SkillScope.Project, LANDING)
];

describe('skillsFor', () => {
  it('leaves Claude Code its own skills of every project and indexes only the other providers folders', () => {
    expect(skillsFor(AcpId.Claude, all, APP).map((s) => s.name)).toEqual(['app-codex', 'landing-codex']);
  });

  it('indexes for Codex what its own folders do not cover, in every project of the workspace', () => {
    expect(skillsFor(AcpId.Codex, all, APP).map((s) => s.name)).toEqual(['mine', 'app-claude', 'landing-claude', 'landing-codex']);
  });

  it('indexes everything for an agent without native skills', () => {
    expect(skillsFor(AcpId.Goose, all, APP)).toHaveLength(all.length);
  });

  it('lists a name once, the first root winning', () => {
    const twice = [skill('same', '.claude/skills', SkillScope.Project, APP), skill('same', '.claude/skills', SkillScope.User, HOME)];

    expect(skillsFor(AcpId.Goose, twice, APP).map((s) => s.root)).toEqual([APP]);
  });
});

describe('skillBrief', () => {
  it('lists name, description and path of each indexed skill and says how to read one', () => {
    const text = skillBrief([skill('deploy', '.claude/skills', SkillScope.Project, APP)]);

    expect(text).toContain('deploy: deploy desc (/work/app/.claude/skills/deploy/SKILL.md)');
    expect(text).toContain('feega_skill_read');
  });

  it('always explains how to propose a skill, and never installs one', () => {
    const text = skillBrief([]);

    expect(text).toContain('.feega/skills-proposed/<name>/SKILL.md');
    expect(text).not.toContain('Available skills');
  });
});
