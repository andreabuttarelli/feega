import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SkillScope, skillsOf } from './skill-files';

const made: string[] = [];

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-skills-'));
  made.push(dir);

  return dir;
};

const skill = (at: string, dir: string, name: string, body: string) => {
  mkdirSync(join(at, dir, name), { recursive: true });
  writeFileSync(join(at, dir, name, 'SKILL.md'), body);
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('skillsOf', () => {
  it('reads the name and description of every skill in every skills folder of a root', async () => {
    const root = folder();
    skill(root, '.claude/skills', 'deploy', '---\nname: deploy\ndescription: Ship the site\n---\nsteps');
    skill(root, '.codex/skills', 'lint', '---\nname: lint\ndescription: "Fix lint: all of it"\n---\n');

    const found = await skillsOf(root, SkillScope.Project);

    expect(found.map(({ name, description, scope, dir }) => ({ name, description, scope, dir }))).toEqual([
      { name: 'deploy', description: 'Ship the site', scope: SkillScope.Project, dir: '.claude/skills' },
      { name: 'lint', description: 'Fix lint: all of it', scope: SkillScope.Project, dir: '.codex/skills' }
    ]);
    expect(found[0].path).toBe(join(root, '.claude/skills/deploy/SKILL.md'));
  });

  it('names a skill after its folder when the frontmatter has no name', async () => {
    const root = folder();
    skill(root, '.agents/skills', 'plain', 'no frontmatter at all');

    expect((await skillsOf(root, SkillScope.User)).map((s) => [s.name, s.description])).toEqual([['plain', '']]);
  });

  it('skips folders without a SKILL.md and roots that do not exist', async () => {
    const root = folder();
    mkdirSync(join(root, '.claude/skills/empty'), { recursive: true });

    expect(await skillsOf(root, SkillScope.Project)).toEqual([]);
    expect(await skillsOf(join(root, 'nope'), SkillScope.Project)).toEqual([]);
  });
});
