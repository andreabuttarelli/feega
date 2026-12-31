import { z } from 'zod';
import { DEFAULT_EXPIRY_MS } from '../../../inspect/src/host/governance/approvals';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown, timeoutMs?: number) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_worktree works only inside a Feega agent chat. Open the agent from the Feega rail.';

export function worktreeTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_worktree: {
      description: 'Open a worktree of another project, a sibling repo or one listed by feega_other_projects, for this run and return the folder to edit. Use it when a change spans projects, such as an API in one repo and its page in another: edit the files under dir, never in the project root. Feega offers each worktree for review. Asking again for the same project returns the same folder.',
      input: { project: z.string().describe('Project path, name or root, as listed in the workspace block of your first message') },
      run: async ({ project }: { project: string }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/worktree', undefined, { chat, project }, DEFAULT_EXPIRY_MS);
        if (typeof reply.error === 'string') {
          throw new Error(reply.error);
        }

        return reply;
      }
    }
  };
}
