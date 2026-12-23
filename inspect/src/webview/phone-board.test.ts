import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { fitView } from './canvas-view';
import { Edit, ITEM_SHEET, PHONE_FIT_INSETS, addressOf, boardTitle } from './phone-board';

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

describe('PHONE_FIT_INSETS', () => {
  it('opens a board with its content inside the screen, clear of the bars', () => {
    const viewport = { w: 390, h: 740 };
    const content = { x: -3000, y: -400, width: 6400, height: 900 };
    const view = fitView(content, viewport, PHONE_FIT_INSETS);
    const left = view.x + content.x * view.scale;
    const right = left + content.width * view.scale;
    const bottom = view.y + (content.y + content.height) * view.scale;

    expect(left).toBeGreaterThanOrEqual(PHONE_FIT_INSETS.left - 0.5);
    expect(right).toBeLessThanOrEqual(viewport.w - PHONE_FIT_INSETS.right + 0.5);
    expect(bottom).toBeLessThanOrEqual(viewport.h - PHONE_FIT_INSETS.bottom + 0.5);
  });
});
