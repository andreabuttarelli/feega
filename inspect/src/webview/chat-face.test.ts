import { describe, expect, it } from 'vitest';
import { bornFace, DEFAULT_FEEGO, lookForChat } from '../../../packages/faces/src';
import { faceOfChat } from './chat-face';
import type { ChatRow } from '../messages';

const project = { ...DEFAULT_FEEGO, face: 'happy' };
const chosen = { ...DEFAULT_FEEGO, color: '#ff5100' };
const chat = (id: string, title: string, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: null, title, updatedAt: 1, createdAt: 1, running: false, ...over });

describe('the face of a chat', () => {
  it('is the project face before any chat, and stays once the first message creates it', () => {
    expect(faceOfChat([chat('a', '')], 'a', project)).toEqual(project);
    expect(faceOfChat([chat('a', 'Tidy', { face: bornFace(project, 0) })], 'a', project)).toEqual(project);
  });

  it('is the same for a blank chat after a relaunch gave it a new id', () => {
    const rows = (blank: string) => [chat('a', 'Tidy'), chat(blank, '')];

    expect(faceOfChat(rows('x'), 'x', project)).toEqual(faceOfChat(rows('y'), 'y', project));
  });

  it('is what the chat keeps, and older chats without one keep a steady face', () => {
    const rows = [chat('a', 'Tidy'), chat('b', 'Ship', { createdAt: 2 }), chat('c', 'Fix', { createdAt: 3, face: chosen })];

    expect(['a', 'b', 'c'].map((id) => faceOfChat(rows, id, project))).toEqual([project, lookForChat('b'), chosen]);
  });
});
