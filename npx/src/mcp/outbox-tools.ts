import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const OUTSIDE_CHAT = 'feega_outbox_prepare works only inside a Feega agent chat. Open the agent from the Feega rail.';
const REFUSED = 'refused';
const GMAIL = 'gmail';

export function outboxTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  return {
    feega_outbox_prepare: {
      description: 'Write an email for the user to approve in the Inbox. Nothing is sent: the message waits there, the user can edit it, and it goes out only when they say yes. You cannot send it. The title is what the message says: plain words a person would say, no tool names, file paths or ids. If it is refused, the result says why: fix it and prepare again.',
      input: {
        title: z.string().describe('What the message says, in plain words, for example "Answer Maya about teams"'),
        to: z.string().describe('The recipient email address'),
        subject: z.string().describe('The email subject'),
        body: z.string().describe('The email text, plain text'),
        project: z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder')
      },
      run: async ({ title, to, subject, body, project }: { title: string; to: string; subject: string; body: string; project?: string }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }

        const reply = await ask('/outbox/prepare', project, { chat, app: GMAIL, title, to, subject, body });
        if (reply.outcome === REFUSED) {
          throw new Error(String(reply.note));
        }

        return reply;
      }
    }
  };
}
