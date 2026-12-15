import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');

const checked = (reply: Record<string, unknown>) => {
  if (typeof reply.error === 'string') {
    throw new Error(reply.error);
  }

  return reply;
};

export function deployTools(ask: Ask): Record<string, Tool> {
  return {
    feega_deploy_get: {
      description: "The project's deploy script (.feega/deploy.sh), run by the Publish button in Feega, or null when there is none yet, with the guide to write one. Needs Feega open in this project.",
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => checked(await ask('/deploy/script', project))
    },
    feega_deploy_set: {
      description: "Save the project's deploy script (.feega/deploy.sh): a sh script that builds and deploys the app to production and prints the live https address last. The Publish button in Feega runs it. Do not run the deploy yourself.",
      input: { script: z.string().describe('The whole sh script'), project: PROJECT },
      run: async ({ script, project }: { script: string; project?: string }) => checked(await ask('/deploy/set', project, { script }))
    }
  };
}
