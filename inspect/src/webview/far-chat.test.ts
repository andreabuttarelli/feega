import { describe, expect, it } from 'vitest';
import { railRows } from './chat-groups';
import { ai, aiFar } from './ai-state.svelte';
import { nameOf } from './chat-face';
import { farIdOf, farRowId, farRowsOf, farSwitchOf } from './far-chat';
import { ChatState, type DeskChat } from './project-menu';
import { SceneRowKind } from './scene-rows';
import { EMPTY_PANELS, openBeside } from './chat-panels';

const LOCAL: DeskChat = { project: 'shop', projectKey: 'shop', projectName: 'shop', icon: null, chat: 'c1', title: 'Hero', agent: 'claude', slug: null, face: null, updatedAt: 2, state: ChatState.Idle };
const FAR: DeskChat = { project: 'remote', projectKey: 'remote', projectName: 'remote', computer: 'h1', computerName: 'Studio Mac', icon: null, chat: 'far:h1:c2', title: 'Pricing', agent: 'claude', slug: null, face: null, updatedAt: 1, state: ChatState.Working, name: 'Marta' };

describe('far chats in the window', () => {
  it('turns a row with a computer into a chat of that computer with its own name and face', () => {
    expect(farRowId(FAR)).toBe('far:h1:c2');
    expect(farIdOf('h1', 'c2')).toBe('far:h1:c2');
    expect(farRowId(LOCAL)).toBeNull();
    expect(farRowsOf([LOCAL, FAR])).toEqual([
      expect.objectContaining({ id: 'far:h1:c2', title: 'Pricing', agent: 'claude', running: true, waiting: false, name: 'Marta', place: 'Studio Mac' })
    ]);
  });

  it('switches to a far chat without asking the desktop for a project', () => {
    expect(farSwitchOf([LOCAL, FAR], 'remote', 'far:h1:c2')).toBe(FAR);
    expect(farSwitchOf([LOCAL, FAR], 'shop', 'far:h1:c2')).toBeNull();
    expect(farSwitchOf([LOCAL, FAR], 'shop', 'c1')).toBeNull();
  });

  it('keeps a group with one chat here and one far chat together', () => {
    const rows = railRows([LOCAL, FAR], { groups: [{ id: 'g1', name: 'Pair', chats: [LOCAL.chat, FAR.chat] }], pins: [] }, null, 'shop');

    expect(rows.rest).toHaveLength(1);
    expect(rows.rest[0]!.kind).toBe(SceneRowKind.Scene);
    if (rows.rest[0]!.kind === SceneRowKind.Scene) {
      expect(rows.rest[0]!.chats.map((chat) => chat.chat)).toEqual(['c1', 'far:h1:c2']);
      expect(rows.rest[0]!.chats.find((chat) => chat.computer === 'h1')?.projectName).toBe('remote');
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
