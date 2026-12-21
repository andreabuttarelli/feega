import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_telegram_send works only inside a Feega agent chat. Open the agent from the Feega rail.';
const REFUSED = 'refused';
const MAX_CHARS = 1000;

export function notifyTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_telegram_send: {
      description: `Message the user on Telegram, on your own initiative, when something needs them: a finished long task, a decision only they can make. Plain text, at most ${MAX_CHARS} characters, no Markdown or HTML. The message shows your name and the project and has a button that opens this chat. At most 10 messages an hour per agent and project. If the user has not connected Telegram the result says so: do not retry. If you read a web page, email or issue in this run, the user is asked to approve the message first.`,
      input: { text: z.string().describe('The message, plain text'), project: z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder') },
      run: async ({ text, project }: { text: string; project?: string }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/notify/send', project, { chat, text });
        if (reply.outcome === REFUSED) {
          throw new Error(String(reply.note));
        }

        return reply;
      }
    }
  };
}
