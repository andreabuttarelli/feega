import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { acceptProposal, dismissProposal, proposedSkills } from './skill-proposals';

const made: string[] = [];

const project = () => {
  const root = mkdtempSync(join(tmpdir(), 'feega-proposals-'));
  made.push(root);

  return root;
};

const draft = (root: string, name: string, body = `---\nname: ${name}\ndescription: Does ${name}\n---\nsteps\n`) => {
  mkdirSync(join(root, '.feega/skills-proposed', name), { recursive: true });
  writeFileSync(join(root, '.feega/skills-proposed', name, 'SKILL.md'), body);
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('skills an agent proposes', () => {
  it('lists each draft with its name and description', async () => {
    const root = project();
    draft(root, 'lint');

    expect(await proposedSkills(root)).toEqual([{ name: 'lint', description: 'Does lint' }]);
  });

  it('lists nothing when no agent proposed anything', async () => {
    expect(await proposedSkills(project())).toEqual([]);
  });

  it('accepting moves the draft into the project skills', async () => {
    const root = project();
    draft(root, 'lint');

    await acceptProposal(root, 'lint');

    expect(readFileSync(join(root, '.claude/skills/lint/SKILL.md'), 'utf8')).toContain('steps');
    expect(existsSync(join(root, '.feega/skills-proposed/lint'))).toBe(false);
  });

  it('accepting never replaces a skill that already exists', async () => {
    const root = project();
    draft(root, 'lint');
    mkdirSync(join(root, '.claude/skills/lint'), { recursive: true });
    writeFileSync(join(root, '.claude/skills/lint/SKILL.md'), 'mine');

    await expect(acceptProposal(root, 'lint')).rejects.toThrow('already exists');
    expect(readFileSync(join(root, '.claude/skills/lint/SKILL.md'), 'utf8')).toBe('mine');
  });

  it('dismissing deletes the draft and installs nothing', async () => {
    const root = project();
    draft(root, 'lint');

    await dismissProposal(root, 'lint');

    expect(existsSync(join(root, '.feega/skills-proposed/lint'))).toBe(false);
    expect(existsSync(join(root, '.claude/skills'))).toBe(false);
  });

  it('refuses a name that leaves the proposals folder', async () => {
    const root = project();

    await expect(acceptProposal(root, '../../etc')).rejects.toThrow('invalid skill name');
    await expect(dismissProposal(root, '..')).rejects.toThrow('invalid skill name');
  });
});
