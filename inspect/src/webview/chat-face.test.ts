import { describe, expect, it } from 'vitest';
import { DEFAULT_FEEGO, lookForChat } from '../../../packages/faces/src';
import { faceOfChat, nameOf } from './chat-face';
import type { ChatRow } from '../messages';

const project = { ...DEFAULT_FEEGO, face: 'happy' };
const chat = (id: string, title: string, createdAt: number, over: Partial<ChatRow> = {}): ChatRow => ({ id, agent: 'claude' as ChatRow['agent'], slug: null, title, updatedAt: 1, createdAt, running: false, ...over });

describe('the chat on screen', () => {
  it('has a face and a name no other blank chat has', () => {
    const rows = [chat('a', '', 1), chat('b', '', 2)];

    expect(faceOfChat(rows, 'a')).not.toEqual(faceOfChat(rows, 'b'));
    expect(nameOf(rows, 'a')).not.toBe(nameOf(rows, 'b'));
  });

  it('gives a chat missing from the open list the look of its own id', () => {
    const rows = [chat('a', 'Hero', 1)];

    expect(faceOfChat(rows, 'elsewhere')).toEqual(lookForChat('elsewhere'));
    expect(faceOfChat(rows, 'elsewhere')).not.toEqual(project);
  });

  it('keeps its name over a topic, unless the person renamed it', () => {
    expect(nameOf([chat('a', 'Tidy the hero', 1, { name: 'Giulia' })], 'a')).toBe('Giulia');
    expect(nameOf([chat('a', 'Hero work', 1, { name: 'Giulia', named: true })], 'a')).toBe('Hero work');
  });

  it('reads the name and face a subagent row carries', () => {
    const face = { shape: 'dome', color: '#ff5100', face: 'happy' };
    const rows = [chat('helper', 'Fix', 1, { parent: 'p', name: 'Beatrice', face })];

    expect(nameOf(rows, 'helper')).toBe('Beatrice');
    expect(faceOfChat(rows, 'helper')).toEqual(face);
  });
});
