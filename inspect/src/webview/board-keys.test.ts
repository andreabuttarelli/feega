import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { KeyAction, KeyFrom, WHOLE_ITEM_ONLY, canvasTakes, keyActionOf, pastedItem } from './board-keys';

const press = (key: string, over = {}) => ({ key, metaKey: false, ctrlKey: false, shiftKey: false, ...over });

describe('board keys', () => {
  it('leaves delete to the element when the selection is inside a frame', () => {
    expect(WHOLE_ITEM_ONLY.has(KeyAction.Delete)).toBe(true);
    expect(WHOLE_ITEM_ONLY.has(KeyAction.Clear)).toBe(false);
  });

  it('maps edit shortcuts the same way for every kind', () => {
    expect(keyActionOf(press('Backspace'))).toBe(KeyAction.Delete);
    expect(keyActionOf(press('z', { metaKey: true }))).toBe(KeyAction.Undo);
    expect(keyActionOf(press('Z', { metaKey: true, shiftKey: true }))).toBe(KeyAction.Redo);
    expect(keyActionOf(press('d', { ctrlKey: true }))).toBe(KeyAction.Duplicate);
    expect(keyActionOf(press('q'))).toBeNull();
  });
});

describe('stacking keys', () => {
  it('command and a closing or opening bracket bring to front and send to back', () => {
    expect(keyActionOf(press(']', { metaKey: true }))).toBe(KeyAction.Front);
    expect(keyActionOf(press('[', { ctrlKey: true }))).toBe(KeyAction.Back);
  });
});

describe('paste', () => {
  it('turns a link, a note and a long markdown paste into the matching item', () => {
    expect(pastedItem('https://feega.app/docs')?.kind).toBe(ItemKind.Link);
    expect(pastedItem('Ask Anna')?.kind).toBe(ItemKind.Text);
    expect(pastedItem('# Findings\n- one')?.kind).toBe(ItemKind.Doc);
    expect(pastedItem('   ')).toBeNull();
  });
});

describe('delete never takes the frame when the target is an element', () => {
  const cases = [
    { key: 'Backspace', from: KeyFrom.Canvas, inside: false, takes: true },
    { key: 'Delete', from: KeyFrom.Canvas, inside: false, takes: true },
    { key: 'Backspace', from: KeyFrom.Canvas, inside: true, takes: false },
    { key: 'Delete', from: KeyFrom.Canvas, inside: true, takes: false },
    { key: 'Backspace', from: KeyFrom.Tree, inside: false, takes: false },
    { key: 'Delete', from: KeyFrom.Tree, inside: false, takes: false },
    { key: 'Backspace', from: KeyFrom.Tree, inside: true, takes: false },
    { key: 'Delete', from: KeyFrom.Tree, inside: true, takes: false }
  ];

  it.each(cases)('$key from the $from with inside=$inside: the board takes it is $takes', ({ key, from, inside, takes }) => {
    const action = keyActionOf(press(key))!;

    expect(canvasTakes(action, { from, inside })).toBe(takes);
  });

  it('keeps undo, redo and select all for the board wherever the focus is, unless inside a frame', () => {
    expect(canvasTakes(KeyAction.All, { from: KeyFrom.Tree, inside: true })).toBe(true);
    expect(canvasTakes(KeyAction.Clear, { from: KeyFrom.Tree, inside: true })).toBe(true);
    expect(canvasTakes(KeyAction.Undo, { from: KeyFrom.Tree, inside: false })).toBe(true);
    expect(canvasTakes(KeyAction.Undo, { from: KeyFrom.Canvas, inside: true })).toBe(false);
  });
});
