import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { fitView } from './canvas-view';
import { Edit, ITEM_SHEET, PHONE_FIT_INSETS, PHONE_ITEM_INSETS, READABLE_SHARE, addressOf, boardTitle, closeUp } from './phone-board';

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

describe('closeUp', () => {
  const viewport = { w: 390, h: 740 };
  const note = { x: 100, y: 100, width: 220, height: 120 };
  const farOut = { scale: 0.1, x: 0, y: 0 };

  it('brings a tiny item to at least the share of the screen width', () => {
    const view = closeUp(farOut, viewport, note, PHONE_ITEM_INSETS);

    expect(note.width * view.scale).toBeGreaterThanOrEqual(viewport.w * READABLE_SHARE - 0.5);
  });

  it('centres the item in the room left above the card', () => {
    const view = closeUp(farOut, viewport, note, PHONE_ITEM_INSETS);
    const middle = view.y + (note.y + note.height / 2) * view.scale;

    expect(middle).toBeCloseTo(PHONE_ITEM_INSETS.top + (viewport.h - PHONE_ITEM_INSETS.top - PHONE_ITEM_INSETS.bottom) / 2, 0);
  });

  it('keeps a view that already shows the item big enough and whole', () => {
    const view = closeUp(farOut, viewport, note, PHONE_ITEM_INSETS);

    expect(closeUp(view, viewport, note, PHONE_ITEM_INSETS)).toBe(view);
  });

  it('never zooms out an item that is already large', () => {
    const wide = { x: 0, y: 0, width: 300, height: 100 };
    const view = closeUp({ scale: 1, x: 20, y: 150 }, viewport, wide, PHONE_ITEM_INSETS);

    expect(view.scale).toBeGreaterThanOrEqual(1);
  });

  it('fits an item taller than the room instead of cutting it off', () => {
    const tall = { x: 0, y: 0, width: 200, height: 2000 };
    const view = closeUp(farOut, viewport, tall, PHONE_ITEM_INSETS);

    expect(tall.height * view.scale).toBeLessThanOrEqual(viewport.h - PHONE_ITEM_INSETS.top - PHONE_ITEM_INSETS.bottom + 0.5);
  });

  it('reads a small note at real size at least', () => {
    const view = closeUp(farOut, viewport, { x: 0, y: 0, width: 100, height: 40 }, PHONE_ITEM_INSETS);

    expect(view.scale).toBeGreaterThanOrEqual(1);
  });
});
