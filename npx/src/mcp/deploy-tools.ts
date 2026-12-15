import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const TARGET = z.enum(['production', 'staging']).optional().describe('Which deploy: production (default) or staging');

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
      description: "The project's deploy script for a target (production: .feega/deploy.sh, staging: .feega/deploy-staging.sh), run by the Publish panel in Feega, or null when there is none yet, with the guide to write one. Needs Feega open in this project.",
      input: { target: TARGET, project: PROJECT },
      run: async ({ target, project }: { target?: string; project?: string }) => checked(await ask(target ? `/deploy/script?target=${target}` : '/deploy/script', project))
    },
    feega_deploy_set: {
      description: "Save the project's deploy script for a target (production: .feega/deploy.sh, staging: .feega/deploy-staging.sh): a sh script that builds and deploys the app and prints the live https address last. The Publish panel in Feega runs it. Do not run the deploy yourself.",
      input: { script: z.string().describe('The whole sh script'), target: TARGET, project: PROJECT },
      run: async ({ script, target, project }: { script: string; target?: string; project?: string }) => checked(await ask('/deploy/set', project, target ? { script, target } : { script }))
    }
  };
}
