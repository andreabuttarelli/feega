import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { Edit, ITEM_SHEET, addressOf, boardTitle } from './phone-board';

describe('ITEM_SHEET', () => {
  it('names every kind of item a board holds', () => {
    for (const kind of Object.values(ItemKind)) {
      expect(ITEM_SHEET[kind].name).not.toBe('');
    }
  });

  it('lets a note and a doc be typed over, and nothing else', () => {
    const typed = Object.values(ItemKind).filter((kind) => ITEM_SHEET[kind].edit === Edit.Text);

    expect(typed).toEqual([ItemKind.Text, ItemKind.Doc]);
  });
});

describe('addressOf', () => {
  it('adds https to what was typed', () => {
    expect(addressOf('feega.app')).toBe('https://feega.app');
  });

  it('keeps an address that has its scheme', () => {
    expect(addressOf('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('gives nothing for an empty field', () => {
    expect(addressOf('   ')).toBeNull();
  });

  it('gives nothing for what is not an address', () => {
    expect(addressOf('not an address')).toBeNull();
  });
});

describe('boardTitle', () => {
  it('shows the name of the open board', () => {
    expect(boardTitle([{ id: 'b1', title: 'Launch post' }], 'b1')).toBe('Launch post');
  });

  it('falls back to boards when none is open', () => {
    expect(boardTitle([], null)).toBe('boards');
  });
});
