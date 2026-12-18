import { z } from 'zod';
import { allSkills, readSkill } from '../../../inspect/src/host/ai/skills/skill-index';
import type { Tool } from './tools';

export function skillTools(home: string, projects: string[]): Record<string, Tool> {
  return {
    feega_skill_read: {
      description: 'Read the full text of a skill from the index in your first message: user skills and the skills of every project of the workspace. Follow it before the task it covers.',
      input: { name: z.string().describe('Skill name, as listed in the index') },
      run: async ({ name }: { name: string }) => {
        const text = await readSkill(name, home, projects);
        if (text === null) {
          const names = (await allSkills(home, projects)).map((skill) => skill.name);
          throw new Error(`no skill ${name}. Skills: ${names.join(', ')}`);
        }

        return { skill: text };
      }
    }
  };
}
