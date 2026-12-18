import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AcpId } from '../acp-agents';
import { allSkills, briefFor, readSkill } from './skill-index';

const made: string[] = [];

const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-index-'));
  made.push(dir);

  return dir;
};

const skill = (at: string, dir: string, name: string) => {
  mkdirSync(join(at, dir, name), { recursive: true });
  writeFileSync(join(at, dir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${name} does it\n---\nbody of ${name}\n`);
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('the skills an agent can use', () => {
  it('finds the user skills and those of every project, user first', async () => {
    const home = folder();
    const app = folder();
    const landing = folder();
    skill(home, '.claude/skills', 'mine');
    skill(app, '.claude/skills', 'app-skill');
    skill(landing, '.codex/skills', 'landing-skill');

    const found = await allSkills(home, [app, landing]);

    expect(found.map((s) => s.name)).toEqual(['mine', 'app-skill', 'landing-skill']);
  });

  it('briefs Codex on the Claude skills of the user and of every project', async () => {
    const home = folder();
    const app = folder();
    const landing = folder();
    skill(home, '.claude/skills', 'mine');
    skill(app, '.codex/skills', 'own');
    skill(landing, '.claude/skills', 'other');

    const text = await briefFor(AcpId.Codex, home, [app, landing]);

    expect(text).toContain('mine: mine does it');
    expect(text).toContain('other: other does it');
    expect(text).not.toContain('own: own does it');
  });

  it('reads one skill by name from any root', async () => {
    const home = folder();
    const app = folder();
    skill(app, '.claude/skills', 'deploy');

    expect(await readSkill('deploy', home, [app])).toContain('body of deploy');
    expect(await readSkill('missing', home, [app])).toBeNull();
  });
});
