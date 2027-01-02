import { describe, expect, it } from 'vitest';
import { ChatState } from './project-menu';
import { SceneListMode, SceneRowKind, sceneRows, type SceneChat } from './scene-rows';

const chat = (id: string, over: Partial<SceneChat> = {}): SceneChat => ({
  project: 'shop',
  chat: id,
  title: id,
  updatedAt: 1,
  state: ChatState.Idle,
  icon: null,
  ...over
});

const sceneOf = (ids: string[], currentChat: string | null = 'one') => ({
  scene: ids,
  currentChat,
  currentProject: 'shop',
  mode: SceneListMode.Grouped,
  off: []
});

describe('sceneRows', () => {
  it('keeps a single chat alone as a normal row', () => {
    const rows = sceneRows([chat('one')], sceneOf(['one']));

    expect(rows).toHaveLength(1);
    expect(rows[0]?.kind).toBe(SceneRowKind.Chat);
  });

  it('makes two chats on the scene one row with two faces', () => {
    const rows = sceneRows([chat('one', { updatedAt: 5 }), chat('two', { updatedAt: 3 })], sceneOf(['one', 'two']));

    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    expect(row.kind).toBe(SceneRowKind.Scene);
    if (row.kind !== SceneRowKind.Scene) {
      return;
    }
    expect(row.chats.map((one) => one.chat)).toEqual(['one', 'two']);
    expect(row.faces).toHaveLength(2);
    expect(row.extra).toBe(0);
    expect(row.title).toBe('one, two');
    expect(row.updatedAt).toBe(5);
  });

  it('shows three chats as one row with three faces', () => {
    const rows = sceneRows([chat('one'), chat('two'), chat('three')], sceneOf(['one', 'two', 'three']));

    const row = rows[0]!;
    expect(row.kind).toBe(SceneRowKind.Scene);
    if (row.kind !== SceneRowKind.Scene) {
      return;
    }
    expect(row.faces).toHaveLength(3);
    expect(row.extra).toBe(0);
    expect(row.title).toBe('one, two, three');
  });

  it('counts the others from four chats', () => {
    const four = sceneRows([chat('one'), chat('two'), chat('three'), chat('four')], sceneOf(['one', 'two', 'three', 'four']));
    const fourRow = four[0]!;
    expect(fourRow.kind).toBe(SceneRowKind.Scene);
    if (fourRow.kind === SceneRowKind.Scene) {
      expect(fourRow.faces).toHaveLength(3);
      expect(fourRow.extra).toBe(1);
    }

    const ids = ['one', 'two', 'three', 'four', 'five', 'six'];
    const six = sceneRows(ids.map((id) => chat(id)), sceneOf(ids));
    const sixRow = six[0]!;
    expect(sixRow.kind).toBe(SceneRowKind.Scene);
    if (sixRow.kind === SceneRowKind.Scene) {
      expect(sixRow.faces).toHaveLength(3);
      expect(sixRow.extra).toBe(3);
    }
  });

  it('sits where the most recent chat of the scene sits', () => {
    const rows = sceneRows(
      [chat('blog', { project: 'blog', updatedAt: 9 }), chat('one', { updatedAt: 8 }), chat('two', { updatedAt: 2 })],
      { ...sceneOf(['one', 'two']), currentChat: 'one' }
    );

    expect(rows.map((row) => row.kind)).toEqual([SceneRowKind.Chat, SceneRowKind.Scene]);
  });

  it('turns back to normal rows when one chat closes back to one', () => {
    const rows = sceneRows([chat('one'), chat('two')], { ...sceneOf(['two']), currentChat: null });

    expect(rows.map((row) => row.kind)).toEqual([SceneRowKind.Chat, SceneRowKind.Chat]);
  });

  it('lets waiting win over running on the row dot', () => {
    const rows = sceneRows(
      [chat('one', { state: ChatState.Working }), chat('two', { state: ChatState.Waiting }), chat('three', { state: ChatState.Idle })],
      sceneOf(['one', 'two', 'three'])
    );
    expect(rows[0]?.kind === SceneRowKind.Scene && rows[0].state).toBe(ChatState.Waiting);

    const working = sceneRows([chat('one', { state: ChatState.Working }), chat('two', { state: ChatState.Idle })], sceneOf(['one', 'two']));
    expect(working[0]?.kind === SceneRowKind.Scene && working[0].state).toBe(ChatState.Working);
  });

  it('shows each match as a normal row while searching', () => {
    const rows = sceneRows([chat('one'), chat('two')], { ...sceneOf(['one', 'two']), mode: SceneListMode.Singles });

    expect(rows.map((row) => row.kind)).toEqual([SceneRowKind.Chat, SceneRowKind.Chat]);
    expect(rows.map((row) => row.kind === SceneRowKind.Chat && row.chat.chat)).toEqual(['one', 'two']);
  });

  it('leaves a chat taken off the scene as a normal row', () => {
    const rows = sceneRows([chat('one'), chat('two')], { ...sceneOf(['one', 'two']), off: ['two'] });

    expect(rows.map((row) => row.kind)).toEqual([SceneRowKind.Chat, SceneRowKind.Chat]);
  });
});
