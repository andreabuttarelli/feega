import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_MODE, EDITOR_MODE_LABEL, EditorMode, SWITCH_LABEL, SWITCH_SHOWN, SwitchMode, editorModeOf, switchOf, tabsOfMode, tabsOfSwitch, modeOn } from './editor-mode';
import { Tab } from './tabs';

describe('editor mode', () => {
  it('opens on Design', () => {
    expect(DEFAULT_EDITOR_MODE).toBe(EditorMode.Design);
  });

  it('has two modes, Design and CMS', () => {
    expect(Object.values(EditorMode).map((m) => EDITOR_MODE_LABEL[m])).toEqual(['Design', 'CMS']);
  });

  it.each(Object.values(EditorMode))('restores a saved %s', (mode) => {
    expect(editorModeOf(mode)).toBe(mode);
  });

  it.each(['content', 'data'])('opens a %s mode saved before CMS in CMS', (saved) => {
    expect(editorModeOf(saved)).toBe(EditorMode.Cms);
  });

  it.each([undefined, '', 'navigate', 'Content'])('falls back to Design for %j', (saved) => {
    expect(editorModeOf(saved)).toBe(EditorMode.Design);
  });

  it('keeps the Agent tab reachable in every mode', () => {
    Object.values(EditorMode).forEach((m) => expect(tabsOfMode(m)).toContain(Tab.Ai));
  });

  it('keeps the Design tabs in Design', () => {
    expect(tabsOfMode(EditorMode.Design)).toEqual([Tab.Ai, Tab.Properties, Tab.Tokens, Tab.Seo, Tab.Changes]);
  });
});

describe('the mode switch', () => {
  it('reads Design, Flows, CMS', () => {
    expect(SWITCH_SHOWN.map((m) => SWITCH_LABEL[m])).toEqual(['Design', 'Flows', 'CMS']);
  });

  it('shows the editor mode when Flows is not on screen', () => {
    expect(switchOf(EditorMode.Design, false)).toBe(SwitchMode.Design);
    expect(switchOf(EditorMode.Cms, false)).toBe(SwitchMode.Cms);
  });

  it('shows Flows whenever Flows is on screen', () => {
    expect(switchOf(EditorMode.Design, true)).toBe(SwitchMode.Flows);
    expect(switchOf(EditorMode.Cms, true)).toBe(SwitchMode.Flows);
  });
});

describe('tabsOfSwitch', () => {
  it('shows only Agent and Changes in Flows', () => {
    expect(tabsOfSwitch(EditorMode.Design, true)).toEqual([Tab.Ai, Tab.Agents, Tab.Changes]);
  });

  it('keeps the tabs of the mode when Flows is not on screen', () => {
    expect(tabsOfSwitch(EditorMode.Design, false)).toEqual(tabsOfMode(EditorMode.Design));
    expect(tabsOfSwitch(EditorMode.Cms, false)).toEqual(tabsOfMode(EditorMode.Cms));
  });
});

describe('modeOn', () => {
  it('has one mode on at a time: Flows turns the editor mode off', () => {
    expect([EditorMode.Design, EditorMode.Cms].map((m) => [SwitchMode.Design, SwitchMode.Flows, SwitchMode.Cms].filter((s) => modeOn(s, m, true)))).toEqual([[SwitchMode.Flows], [SwitchMode.Flows]]);
  });

  it('turns on the mode of the editor when Flows is not on screen', () => {
    expect(modeOn(SwitchMode.Cms, EditorMode.Cms, false)).toBe(true);
    expect(modeOn(SwitchMode.Design, EditorMode.Cms, false)).toBe(false);
    expect(modeOn(SwitchMode.Design, EditorMode.Design, false)).toBe(true);
  });
});
