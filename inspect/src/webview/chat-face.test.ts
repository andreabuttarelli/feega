import { describe, expect, it } from 'vitest';
import { DEFAULT_FEEGO } from '../../../packages/faces/src';
import { faceOfChat, nameOf } from './chat-face';
import type { ChatRow } from '../messages';

const project = { ...DEFAULT_FEEGO, face: 'happy' };
const chat = (id: string, title: string, createdAt: number, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: null, title, updatedAt: 1, createdAt, running: false, ...over });

describe('the chat on screen', () => {
  it('has a face and a name no other blank chat has', () => {
    const rows = [chat('a', '', 1), chat('b', '', 2)];

    expect(faceOfChat(rows, 'a', project)).not.toEqual(faceOfChat(rows, 'b', project));
    expect(nameOf(rows, 'a')).not.toBe(nameOf(rows, 'b'));
  });

  it('keeps its name over a topic, unless the person renamed it', () => {
    expect(nameOf([chat('a', 'Tidy the hero', 1, { name: 'Giulia' })], 'a')).toBe('Giulia');
    expect(nameOf([chat('a', 'Hero work', 1, { name: 'Giulia', named: true })], 'a')).toBe('Hero work');
  });
});
