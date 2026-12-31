import { describe, expect, it } from 'vitest';
import { Hub, type Source } from '../transport/hub';
import { NO_PROJECT, type Thread } from '../transport/types';
import type { Api } from '../transport/relay';
import { projectChatId } from './chat-id';
import { openSpace, spaceOfChat } from './personal';

const answering = (status: number, body: unknown): Api => ({ base: 'https://oh.feega.app', token: 't', send: async () => ({ ok: status === 200, status, json: async () => body }) }) as unknown as Api;

const threadsOf = (project: string | null): Source =>
  ({ id: 'cloud-s1', label: 'Cloud', project, scoped: true, transport: { listThreads: async () => [{ id: 'c1', project: 'app', title: 'Hi', updatedAt: 1, parent: null }] as unknown as Thread[] } }) as unknown as Source;

describe('the space for chats without a project', () => {
  it('is given by the account, and missing when the site does not offer it', async () => {
    expect(await openSpace(answering(200, { id: 's1' }))).toEqual({ id: 's1', name: NO_PROJECT });
    expect(await openSpace(answering(404, {}))).toBeNull();
  });

  it('lists its chats with no project and finds itself again from one of them', async () => {
    const [chat] = await new Hub([threadsOf(NO_PROJECT)]).listThreads();

    expect(chat).toMatchObject({ id: projectChatId('s1', 'c1'), project: '', free: true });
    expect(spaceOfChat(chat.id, chat)).toEqual({ id: 's1', name: NO_PROJECT });
  });

  it('is not mistaken for a real Cloud project', async () => {
    const [chat] = await new Hub([threadsOf('shop')]).listThreads();

    expect(chat.project).toBe('shop');
    expect(spaceOfChat(chat.id, chat)).toBeNull();
  });
});
