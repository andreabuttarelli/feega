import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');
const OUTSIDE_CHAT = 'feega_message_agent works only inside a Feega agent chat. Open the agent from the Feega rail.';
const LATER = 'Delivered. The reply will arrive in your thread as a message starting with Reply from.';
export const POLL_MS = 25_000;
const MAX_WAIT_MS = 12 * 60 * 1000;
const MAX_ROUNDS = Math.ceil(MAX_WAIT_MS / POLL_MS);
const TOO_LONG = 'The teammate is still working after a long wait. Carry on without the reply.';

const failure = (reply: Record<string, unknown>): Error => new Error(String(reply.error));

export function teamTools(ask: Ask, chat: string | undefined): Record<string, Tool> {
  async function awaited(handle: string, project?: string): Promise<unknown> {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const reply = await ask(`/team/reply?handle=${encodeURIComponent(handle)}&waitMs=${POLL_MS}`, project);
      if (typeof reply.error === 'string') {
        throw failure(reply);
      }
      if (reply.pending !== true) {
        return reply;
      }
    }

    throw new Error(TOO_LONG);
  }

  return {
    feega_team: {
      description: 'The agents of this project: slug, name, role and provider of each, and the chats in your group with their address. Message one with feega_message_agent.',
      input: { project: PROJECT },
      run: async ({ project }: { project?: string }) => {
        const reply = await ask(chat ? `/team?chat=${encodeURIComponent(chat)}` : '/team', project);
        if (typeof reply.error === 'string') {
          throw failure(reply);
        }

        return reply;
      }
    },
    feega_message_agent: {
      description: 'Message another agent of this project, by slug from feega_team, or a chat in your group, by its address. A slug continues that agent\'s latest chat, or starts one, with your name on the message. A chat in your group always answers later, in your thread. With wait true this returns its reply; otherwise the reply arrives later as "Reply from <name>: ...". Limits: not yourself, not back along the chain, 4 deep, 8 messages.',
      input: {
        to: z.string().describe('Slug of the agent, or address of a chat in your group, from feega_team'),
        message: z.string().describe('What you need from it, with the context it lacks'),
        wait: z.boolean().optional().describe('Wait for the reply and return it'),
        project: PROJECT
      },
      run: async ({ to, message, wait = false, project }: { to: string; message: string; wait?: boolean; project?: string }) => {
        if (!chat) {
          throw new Error(OUTSIDE_CHAT);
        }
        const sent = await ask('/team/message', project, { from: chat, to, text: message, wait });
        if (sent.ok !== true) {
          throw failure(sent);
        }
        const handle = String(sent.handle);

        return wait && sent.later !== true ? awaited(handle, project) : { handle, note: LATER };
      }
    }
  };
}
