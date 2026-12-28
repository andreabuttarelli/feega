import { z } from 'zod';
import { Isolation } from '../../../inspect/src/host/ai/delegate-text';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_delegate works only inside a Feega agent chat. Open the agent from the Feega rail.';
const LATER = 'Started in the background. Its result arrives in this chat as a message starting with Reply from. Carry on, or end your turn.';

export const DELEGATE_INSTRUCTIONS = 'For a long or independent subtask, never a small edit, call feega_delegate: its result arrives in this chat. What the user asks for wins ("one with Claude, one with Codex"); otherwise pick provider, model and effort by the work. Call it without a task to list what is available.\nIn Claude Code, start subagents with run_in_background true when offered.';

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
        isolation: z.enum([Isolation.Worktree, Isolation.Project]).optional().describe('worktree (default) or project')
      },
      run: async ({ task, title, isolation, provider, model, effort }: { task?: string; title?: string; isolation?: Isolation; provider?: string; model?: string; effort?: string }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/delegate', undefined, { chat, task, title, isolation, provider, model, effort });
        if (reply.ok !== true) {
          throw new Error(String(reply.error));
        }

        return task === undefined ? { providers: reply.providers } : { id: String(reply.chat), note: LATER };
      }
    }
  };
}
