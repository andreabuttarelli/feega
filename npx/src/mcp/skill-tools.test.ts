import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { skillTools } from './skill-tools';

const project = () => {
  const root = mkdtempSync(join(tmpdir(), 'skill-tools-'));
  mkdirSync(join(root, '.claude/skills/deploy'), { recursive: true });
  writeFileSync(join(root, '.claude/skills/deploy/SKILL.md'), '---\nname: deploy\ndescription: ship\n---\nrun the deploy\n');

  return root;
};

describe('skill tools', () => {
  it('read a skill by name', async () => {
    const tools = skillTools(mkdtempSync(join(tmpdir(), 'home-')), [project()]);

    expect(await tools.feega_skill_read.run({ name: 'deploy' })).toEqual({ skill: expect.stringContaining('run the deploy') });
  });

  it('say which skills exist when the name is wrong', async () => {
    const tools = skillTools(mkdtempSync(join(tmpdir(), 'home-')), [project()]);

    await expect(tools.feega_skill_read.run({ name: 'nope' })).rejects.toThrow('no skill nope. Skills: deploy');
  });
});
