import { describe, expect, it } from 'vitest';
import { railRows } from './chat-groups';
import { ai, aiFar } from './ai-state.svelte';
import { nameOf } from './chat-face';
import { farIdOf, farRowId, farRowsOf, farSwitchOf, matchesCurrent, rawFarOf } from './far-chat';
import { ChatState, type DeskChat } from './project-menu';
import { SceneRowKind } from './scene-rows';
import { EMPTY_PANELS, openBeside } from './chat-panels';

const LOCAL: DeskChat = { project: 'shop', projectKey: 'shop', projectName: 'shop', icon: null, chat: 'c1', title: 'Hero', agent: 'claude', slug: null, face: null, updatedAt: 2, state: ChatState.Idle };
const FAR: DeskChat = { project: 'remote', projectKey: 'remote', projectName: 'remote', computer: { id: 'h1', name: 'Studio Mac', online: true, remote: 'c2' }, icon: null, chat: 'c2', title: 'Pricing', agent: 'claude', slug: null, face: null, updatedAt: 1, state: ChatState.Working, name: 'Marta' };
const AWAY: DeskChat = { project: 'abcdef', projectKey: 'abcdef', projectName: 'blog', computer: { id: 'h1', name: 'Studio Mac', online: false, remote: 'away:abcdef:c3' }, icon: null, chat: 'c3', title: 'Post', agent: 'claude', slug: null, face: null, updatedAt: 1, state: ChatState.Idle };

describe('far chats in the window', () => {
  it('turns a row with a computer into a chat of that computer with its own name and face', () => {
    expect(farIdOf('h1', 'c2')).toBe('far:h1:c2');
    expect(farRowId(FAR)).toBe('far:h1:c2');
    expect(farRowId(AWAY)).toBe('far:h1:away:abcdef:c3');
    expect(rawFarOf('far:h1:c2')).toBe('c2');
    expect(rawFarOf('far:h1:away:abcdef:c3')).toBe('c3');
    expect(farRowId(LOCAL)).toBeNull();
    expect(farRowsOf([LOCAL, FAR])).toEqual([
      expect.objectContaining({ id: 'far:h1:c2', title: 'Pricing', agent: 'claude', running: true, waiting: false, name: 'Marta', place: 'Studio Mac' })
    ]);
  });

  it('keeps the raw id in chat and the id to send there in computer.remote', () => {
    expect(FAR.chat).toBe('c2');
    expect(FAR.computer?.remote).toBe('c2');
    expect(AWAY.chat).toBe('c3');
    expect(AWAY.computer?.remote).toBe('away:abcdef:c3');
  });

  it('switches to a far chat without asking the desktop for a project', () => {
    expect(farSwitchOf([LOCAL, FAR], 'remote', 'far:h1:c2')).toBe(FAR);
    expect(farSwitchOf([LOCAL, FAR], 'remote', 'c2')).toBe(FAR);
    expect(farSwitchOf([LOCAL, FAR], 'shop', 'far:h1:c2')).toBeNull();
    expect(farSwitchOf([LOCAL, FAR], 'shop', 'c1')).toBeNull();
  });

  it('lights up the far row when its far id is the open chat, without matching a local row of the same raw id', () => {
    expect(matchesCurrent(FAR, 'far:h1:c2', 'shop')).toBe(true);
    expect(matchesCurrent(AWAY, 'far:h1:away:abcdef:c3', 'shop')).toBe(true);
    expect(matchesCurrent(LOCAL, 'far:h1:c2', 'shop')).toBe(false);
    expect(matchesCurrent(FAR, 'c2', 'shop')).toBe(true);
    expect(matchesCurrent(LOCAL, 'c1', 'shop')).toBe(true);
    expect(matchesCurrent(LOCAL, 'c1', 'blog')).toBe(false);
  });

  it('keeps a group with one chat here and one far chat together', () => {
    const rows = railRows([LOCAL, FAR], { groups: [{ id: 'g1', name: 'Pair', chats: [LOCAL.chat, FAR.chat] }], pins: [] }, null, 'shop');

    expect(rows.rest).toHaveLength(1);
    expect(rows.rest[0]!.kind).toBe(SceneRowKind.Scene);
    if (rows.rest[0]!.kind === SceneRowKind.Scene) {
      expect(rows.rest[0]!.chats.map((chat) => chat.chat)).toEqual(['c1', 'c2']);
      expect(rows.rest[0]!.chats.find((chat) => chat.computer?.id === 'h1')?.projectName).toBe('remote');
    }
  });

  it('keeps one chat here and one far chat as panes beside each other', () => {
    let layout = openBeside(EMPTY_PANELS, 'c1');
    layout = openBeside(layout, 'far:h1:c2');

    expect(layout.panels.map((panel) => panel.chat)).toEqual(['c1', 'far:h1:c2']);
  });

  it('keeps the far face and name in the chat list', () => {
    aiFar([]);
    aiFar(farRowsOf([FAR]));

    expect(ai.chats).toEqual([expect.objectContaining({ id: 'far:h1:c2', name: 'Marta', place: 'Studio Mac' })]);
    expect(nameOf(ai.chats, 'far:h1:c2')).toBe('Marta');
    aiFar([]);
  });
});
