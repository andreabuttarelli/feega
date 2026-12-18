import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SkillDecision } from '../../../messages';
import { skillInbox } from './skill-inbox';
import type { ProposedSkill } from './skill-proposals';

const made: string[] = [];

const setup = () => {
  const root = mkdtempSync(join(tmpdir(), 'feega-inbox-'));
  made.push(root);
  mkdirSync(join(root, '.feega/skills-proposed/lint'), { recursive: true });
  writeFileSync(join(root, '.feega/skills-proposed/lint/SKILL.md'), '---\nname: lint\ndescription: Fix lint\n---\n');
  const shown: ProposedSkill[][] = [];
  const failures: string[] = [];

  return { root, shown, failures, inbox: skillInbox({ root: () => root, show: (skills) => void shown.push(skills), fail: (text) => void failures.push(text) }) };
};

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('the skill proposals shown to the user', () => {
  it('shows what the agents drafted', async () => {
    const { inbox, shown } = setup();

    await inbox.refresh();

    expect(shown.at(-1)).toEqual([{ name: 'lint', description: 'Fix lint' }]);
  });

  it('accepting installs the skill and shows the list without it', async () => {
    const { inbox, shown, root } = setup();

    await inbox.decide('lint', SkillDecision.Accept);

    expect(existsSync(join(root, '.claude/skills/lint/SKILL.md'))).toBe(true);
    expect(shown.at(-1)).toEqual([]);
  });

  it('dismissing deletes the draft and installs nothing', async () => {
    const { inbox, shown, root } = setup();

    await inbox.decide('lint', SkillDecision.Dismiss);

    expect(existsSync(join(root, '.claude/skills'))).toBe(false);
    expect(shown.at(-1)).toEqual([]);
  });

  it('tells the user when the skill cannot be installed', async () => {
    const { inbox, failures, root } = setup();
    mkdirSync(join(root, '.claude/skills/lint'), { recursive: true });

    await inbox.decide('lint', SkillDecision.Accept);

    expect(failures).toEqual(['skill lint already exists']);
  });
});
