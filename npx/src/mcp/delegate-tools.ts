import { z } from 'zod';
import { Isolation } from '../../../inspect/src/host/ai/delegate-text';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_delegate works only inside a Feega agent chat. Open the agent from the Feega rail.';
const LATER = 'Started in the background. Its result arrives in this chat as a message starting with Reply from. Carry on, or end your turn.';

export const DELEGATE_INSTRUCTIONS = 'For a long or independent subtask, never a small edit, call feega_delegate: its result arrives in this chat.\nIn Claude Code, start subagents with run_in_background true when offered.';

export function delegateTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_delegate: {
      description: 'Start a long or independent subtask, never a small edit, as a background agent; returns its id at once. Its summary arrives here. Isolation worktree (default): the user reviews its changes. project: edits the project folder, for a read-only review. It cannot delegate again.',
      input: {
        task: z.string().describe('The whole task, with the context the agent lacks: it sees none of this conversation'),
        title: z.string().optional().describe('A few words that name the run in the chat list'),
        isolation: z.enum([Isolation.Worktree, Isolation.Project]).optional().describe('worktree (default) or project')
      },
      run: async ({ task, title, isolation }: { task: string; title?: string; isolation?: Isolation }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/delegate', undefined, { chat, task, title, isolation });
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return { id: String(reply.chat), note: LATER };
      }
    }
  };
}
