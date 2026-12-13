import { describe, expect, it } from 'vitest';
import { BottomItem, bottomItemsOf } from './bottom-bar';
import { EditorMode } from './editor-mode';

describe('bottomItemsOf', () => {
  it('keeps the content editor to undo and redo', () => {
    expect(bottomItemsOf(EditorMode.Cms)).toEqual([BottomItem.Undo, BottomItem.Redo]);
  });

  it('gives the CMS no terminal, motion, comments or design switch', () => {
    const items = bottomItemsOf(EditorMode.Cms);

    for (const gone of [BottomItem.Logs, BottomItem.Motion, BottomItem.Comments, BottomItem.DesignSwitch]) {
      expect(items).not.toContain(gone);
    }
  });

  it('keeps every tool in Design', () => {
    expect(bottomItemsOf(EditorMode.Design)).toEqual(expect.arrayContaining([BottomItem.Logs, BottomItem.Motion, BottomItem.Comments, BottomItem.DesignSwitch, BottomItem.Undo, BottomItem.Redo]));
  });

  it('keeps the session bar in Design and out of the content editor', () => {
    expect(bottomItemsOf(EditorMode.Design)).toContain(BottomItem.Session);
    expect(bottomItemsOf(EditorMode.Changes)).toContain(BottomItem.Session);
    expect(bottomItemsOf(EditorMode.Cms)).not.toContain(BottomItem.Session);
  });

  it('says something for every mode', () => {
    for (const mode of Object.values(EditorMode)) {
      expect(bottomItemsOf(mode).length).toBeGreaterThan(0);
    }
  });
});
