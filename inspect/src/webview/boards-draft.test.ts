import { expect, it, vi } from 'vitest';
import type { Ask } from '../../../packages/boards/src/files';
import { ItemKind } from '../../../packages/boards/src/model';
import { ToHost } from '../messages';
import { addItem, boardOf, boards, connectBoards, draftBoard, heardBoards, renameBoard, undo } from './boards-state.svelte';

const log: Ask[] = [];
let full = false;

const connect = () =>
  connectBoards((message) => {
    if (message.kind !== ToHost.Boards) {
      return;
    }
    const { id, ask } = message;
    log.push(ask);
    const made = { id: 'untitled-board', title: 'Untitled board', items: [] };
    setTimeout(() => heardBoards(id, ask.op === 'list' ? { ok: true, boards: [] } : full ? { ok: false, reason: 'the disk is full' } : ask.op === 'create' ? { ok: true, board: made } : { ok: true }));
  });

const writes = () => log.map((one) => one.op).filter((op) => op !== 'list');

it('keeps a blank board out of the folder until something is on it', async () => {
  connect();
  await vi.waitFor(() => expect(boards.loaded).toBe(true));

  const id = draftBoard();
  undo(id);
  await new Promise((done) => setTimeout(done, 20));
  expect(boardOf(id)).not.toBeNull();
  expect(writes()).toEqual([]);

  addItem(id, { kind: ItemKind.Text, content: 'hello' });
  renameBoard(id, 'Posters');
  await vi.waitFor(() => expect(writes()).toEqual(['create', 'add', 'rename']));
  expect(boards.draft).toBeNull();
});

it('writes what was drawn once the folder takes it', async () => {
  boards.list = [];
  log.length = 0;
  full = true;
  const id = draftBoard();
  addItem(id, { kind: ItemKind.Text, content: 'hello' });
  await vi.waitFor(() => expect(boards.unsaved).toBe(true));

  full = false;
  log.length = 0;
  await vi.waitFor(() => expect(writes()).toEqual(['create', 'add']), 5000);
}, 8000);
