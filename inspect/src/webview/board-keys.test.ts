import { describe, expect, it } from 'vitest';
import { ItemKind } from '../../../packages/boards/src/model';
import { KeyAction, WHOLE_ITEM_ONLY, keyActionOf, pastedItem } from './board-keys';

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
