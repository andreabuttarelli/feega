import { z } from 'zod';
import { DEFAULT_EXPIRY_MS } from '../../../inspect/src/host/governance/approvals';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown, timeoutMs?: number) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_other_projects works only inside a Feega agent chat. Open the agent from the Feega rail.';
const NO_PROJECTS = 'There are no other projects here.';

type Input = { project?: string; path?: string; search?: string };

export function otherProjectTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_other_projects: {
      description: 'Look into the person\'s other projects on this machine, read only. Use it when the person mentions another of their projects or asks to match something there. Without project it lists the available project names. The person is asked permission the first time a chat looks into a project. To change files in that project, call feega_worktree with the same project name.',
      input: {
        project: z.string().optional().describe('Name of the other project to inspect; omit to list the available project names'),
        path: z.string().optional().describe('Relative file path to read inside that project'),
        search: z.string().optional().describe('Case-insensitive plain text to search for across that project')
      },
      run: async ({ project, path, search }: Input) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const body = {
          chat,
          ...(project ? { project } : {}),
          ...(path ? { path } : {}),
          ...(search ? { search } : {})
        };
        const reply = await ask('/other-projects', undefined, body, DEFAULT_EXPIRY_MS);
        if (typeof reply.error === 'string') {
          throw new Error(reply.error);
        }
        if (Array.isArray(reply.projects) && reply.projects.length === 0) {
          return { projects: [], note: NO_PROJECTS };
        }

        return reply;
      }
    }
  };
}
