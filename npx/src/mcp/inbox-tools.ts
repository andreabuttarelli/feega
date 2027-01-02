import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_inbox_post works only inside a Feega agent chat. Open the agent from the Feega rail.';
const REFUSED = 'refused';

export function inboxTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_inbox_post: {
      description: 'Put a message in the Inbox of the user when you need a decision and they may not be looking at this chat. The answer they press, or the reply they write, comes back to this chat as their message. Not for progress reports. If it is refused, the result says why: fix it and post again.',
      input: {
        title: z.string().describe('What you need, in plain words a person would say, for example "New pricing headline is ready"'),
        body: z.string().describe('What they need to know to decide, in short Markdown. Add a picture only when they must see it to decide'),
        answers: z.array(z.string()).describe('1 to 3 short answers they can press, the one you suggest first, for example ["Approve", "Reject"]. "Later" is always there, do not add it'),
        project: z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder')
      },
      run: async ({ title, body, answers, project }: { title: string; body: string; answers: string[]; project?: string }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/inbox/post', project, { chat, title, body, answers });
        if (reply.outcome === REFUSED) {
          throw new Error(String(reply.note));
        }

        return reply;
      }
    }
  };
}
