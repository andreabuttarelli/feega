import { describe, expect, it } from 'vitest';
import { AskTarget, BottomItem, PAGE_VIEW_ITEMS, askTargetOf, bottomItemsOf, staysBeside } from './bottom-bar';
import { EditorMode } from './editor-mode';

describe('bottomItemsOf', () => {
  it('keeps the content editor to undo and redo', () => {
    expect(bottomItemsOf(EditorMode.Cms)).toEqual([BottomItem.Undo, BottomItem.Redo]);
  });

  it('gives the CMS no terminal, motion, comments or design switch', () => {
    const items = bottomItemsOf(EditorMode.Cms);

    for (const gone of [BottomItem.Logs, BottomItem.Motion, BottomItem.DesignSwitch]) {
      expect(items).not.toContain(gone);
    }
  });

  it('offers Talk in Design, Flows and the page view, never in the CMS', () => {
    expect(bottomItemsOf(EditorMode.Design)).toContain(BottomItem.Talk);
    expect(bottomItemsOf(EditorMode.Flows)).toContain(BottomItem.Talk);
    expect(PAGE_VIEW_ITEMS).toContain(BottomItem.Talk);
    expect(bottomItemsOf(EditorMode.Cms)).not.toContain(BottomItem.AskAgent);
    expect(bottomItemsOf(EditorMode.Cms)).not.toContain(BottomItem.Talk);
  });

  it('leads the page view bar with Talk and Ask agent, then the mode, then the tools', () => {
    expect(PAGE_VIEW_ITEMS).toEqual([BottomItem.Talk, BottomItem.AskAgent, BottomItem.DesignSwitch, BottomItem.Compare, BottomItem.Undo, BottomItem.Redo, BottomItem.Motion, BottomItem.Warnings, BottomItem.Logs]);
  });

  it('keeps every tool in Design', () => {
    expect(bottomItemsOf(EditorMode.Design)).toEqual(expect.arrayContaining([BottomItem.Logs, BottomItem.Motion, BottomItem.Warnings, BottomItem.DesignSwitch, BottomItem.Undo, BottomItem.Redo]));
  });

  it('puts Compare with the tools in Design, Flows and the page view, never in the CMS', () => {
    expect(bottomItemsOf(EditorMode.Design)).toContain(BottomItem.Compare);
    expect(bottomItemsOf(EditorMode.Flows)).toContain(BottomItem.Compare);
    expect(PAGE_VIEW_ITEMS).toContain(BottomItem.Compare);
    expect(bottomItemsOf(EditorMode.Cms)).not.toContain(BottomItem.Compare);
  });

  it('has no session controls: they live in the top bar menu', () => {
    expect(Object.values(BottomItem)).not.toContain('session');
  });

  it('says something for every mode', () => {
    for (const mode of Object.values(EditorMode)) {
      expect(bottomItemsOf(mode).length).toBeGreaterThan(0);
    }
  });
});

describe('the bottom bar beside an open agent chat', () => {
  const items = [BottomItem.Talk, BottomItem.AskAgent, BottomItem.Undo];

  it('keeps Talk and Ask while no chat is visible', () => {
    expect(staysBeside(items, { open: false, recording: false })).toEqual(items);
  });

  it('drops Talk and Ask while a chat is visible, docked or floating', () => {
    expect(staysBeside(items, { open: true, recording: false })).toEqual([BottomItem.Undo]);
  });

  it('keeps Talk while a recording runs, then drops it when it ends', () => {
    expect(staysBeside(items, { open: true, recording: true })).toEqual([BottomItem.Talk, BottomItem.Undo]);
    expect(staysBeside(items, { open: true, recording: false })).not.toContain(BottomItem.Talk);
  });

  it('sends the shortcut to the chat field when a chat is visible', () => {
    expect(askTargetOf(true)).toBe(AskTarget.Chat);
    expect(askTargetOf(false)).toBe(AskTarget.Quick);
  });
});
