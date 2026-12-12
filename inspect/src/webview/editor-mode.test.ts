import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_MODE, EDITOR_OF, EditorMode, LeftPanel, MODES, RailIcon, RightPanel, SWITCH_LABEL, SWITCH_SHOWN, SwitchMode, editorModeOf, modeOn, switchOf, tabsOfSwitch } from './editor-mode';
import { Tab } from './tabs';

describe('editor mode', () => {
  it('opens on Design', () => {
    expect(DEFAULT_EDITOR_MODE).toBe(EditorMode.Design);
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
});

describe('the mode table', () => {
  it('has one row per mode, Personas included', () => {
    expect(Object.keys(MODES).sort()).toEqual(Object.values(SwitchMode).sort());
  });

  it('shows the modes in the order of the rail', () => {
    expect(SWITCH_SHOWN.map((m) => SWITCH_LABEL[m])).toEqual(['Design', 'Flows', 'CMS', 'Agents', 'Personas', 'SEO', 'Changes']);
  });

  it('gives every mode its own icon', () => {
    const icons = Object.values(MODES).map((spec) => spec.icon);

    expect(new Set(icons).size).toBe(Object.values(RailIcon).length);
  });

  it('says which panels each mode shows', () => {
    const panels = (mode: SwitchMode) => [MODES[mode].left, MODES[mode].right];

    expect(panels(SwitchMode.Design)).toEqual([LeftPanel.Editor, RightPanel.Style]);
    expect(panels(SwitchMode.Flows)).toEqual([LeftPanel.Flows, RightPanel.None]);
    expect(panels(SwitchMode.Cms)).toEqual([LeftPanel.Collections, RightPanel.Preview]);
    expect(panels(SwitchMode.Agents)).toEqual([LeftPanel.Tests, RightPanel.None]);
    expect(panels(SwitchMode.Personas)).toEqual([LeftPanel.None, RightPanel.None]);
    expect(panels(SwitchMode.Seo)).toEqual([LeftPanel.Seo, RightPanel.Style]);
    expect(panels(SwitchMode.Changes)).toEqual([LeftPanel.Changes, RightPanel.Style]);
  });
});

describe('switching', () => {
  it('shows the editor mode when Flows is not on screen', () => {
    expect(switchOf(EditorMode.Design, false)).toBe(SwitchMode.Design);
    expect(switchOf(EditorMode.Cms, false)).toBe(SwitchMode.Cms);
    expect(switchOf(EditorMode.Agents, false)).toBe(SwitchMode.Agents);
    expect(switchOf(EditorMode.Personas, false)).toBe(SwitchMode.Personas);
    expect(switchOf(EditorMode.Seo, false)).toBe(SwitchMode.Seo);
    expect(switchOf(EditorMode.Changes, false)).toBe(SwitchMode.Changes);
  });

  it('shows Flows whenever Flows is on screen', () => {
    Object.values(EditorMode).forEach((m) => expect(switchOf(m, true)).toBe(SwitchMode.Flows));
  });

  it('maps every editor switch back to its editor mode', () => {
    expect(EDITOR_OF[SwitchMode.Agents]).toBe(EditorMode.Agents);
    expect(EDITOR_OF[SwitchMode.Cms]).toBe(EditorMode.Cms);
    expect(EDITOR_OF[SwitchMode.Design]).toBe(EditorMode.Design);
  });

  it('has one mode on at a time', () => {
    const on = (editor: EditorMode, flows: boolean) => SWITCH_SHOWN.filter((s) => modeOn(s, editor, flows));

    expect(on(EditorMode.Design, true)).toEqual([SwitchMode.Flows]);
    expect(on(EditorMode.Agents, false)).toEqual([SwitchMode.Agents]);
    expect(on(EditorMode.Cms, false)).toEqual([SwitchMode.Cms]);
  });
});

describe('tabsOfSwitch', () => {
  it('keeps only Style in the right bar of Design, SEO and Changes', () => {
    expect(tabsOfSwitch(EditorMode.Design, false)).toEqual([Tab.Properties]);
    expect(tabsOfSwitch(EditorMode.Seo, false)).toEqual([Tab.Properties]);
    expect(tabsOfSwitch(EditorMode.Changes, false)).toEqual([Tab.Properties]);
  });

  it.each([[EditorMode.Cms, false], [EditorMode.Agents, false], [EditorMode.Personas, false], [EditorMode.Design, true]] as const)('shows no tab in %s, flows %s', (mode, flows) => {
    expect(tabsOfSwitch(mode, flows)).toEqual([]);
  });
});
