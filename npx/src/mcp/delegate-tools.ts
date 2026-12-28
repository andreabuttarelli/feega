import { z } from 'zod';
import { Isolation } from '../../../inspect/src/host/ai/delegate-text';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_delegate works only inside a Feega agent chat. Open the agent from the Feega rail.';
const LATER = 'Started in the background. Its result arrives in this chat as a message starting with Reply from. Carry on, or end your turn.';

export const DELEGATE_INSTRUCTIONS = 'For a long or independent subtask, never a small edit, call feega_delegate: its result arrives in this chat. What the user asks for wins ("one with Claude, one with Codex"); otherwise give each helper the cheapest model that does the job well, from any provider listed (DeepSeek under a Claude lead is fine): search, reading, checks, and code with a clear task. Keep a strong model for planning and for hard problems a cheaper one failed to solve. Call it without a task to list what is available. To stop, continue or read the full result of a helper you started, pass its id as helper with an action.\nIn Claude Code, start subagents with run_in_background true when offered.';

export function delegateTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_delegate: {
      description: 'Start a long or independent subtask, never a small edit, as a background agent; returns its id at once. Its summary arrives here. Isolation worktree (default): the user reviews its changes. project: edits the project folder, for a read-only review. It cannot delegate again. Optional provider, model and effort pick what the agent runs on, default the chat\'s own; call without a task to list the providers installed here with their models and reasoning levels.',
      input: {
        task: z.string().optional().describe('The whole task, with the context the agent lacks: it sees none of this conversation. Leave out to list providers instead'),
        provider: z.string().optional().describe('Provider id from the list, for example claude or codex'),
        model: z.string().optional().describe('Model id or name from the list'),
        effort: z.string().optional().describe('Reasoning level id or name from the list'),
        title: z.string().optional().describe('A few words that name the run in the chat list'),
        helper: z.string().optional().describe('Id of one of your own helpers, to act on it with action'),
        action: z.enum(['stop', 'continue', 'result']).optional().describe('With helper: stop it, continue it with a new task, or read its whole result'),
        page: z.number().optional().describe('With action result: page of the full result, from 1'),
        isolation: z.enum([Isolation.Worktree, Isolation.Project]).optional().describe('worktree (default) or project')
      },
      run: async ({ task, title, isolation, provider, model, effort, helper, action, page }: { task?: string; title?: string; isolation?: Isolation; provider?: string; model?: string; effort?: string; helper?: string; action?: string; page?: number }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/delegate', undefined, { chat, task, title, isolation, provider, model, effort, helper, action, page });
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        if (helper) {
          return reply;
        }

        return task === undefined ? { providers: reply.providers } : { id: String(reply.chat), note: LATER };
      }
    }
  };
}
