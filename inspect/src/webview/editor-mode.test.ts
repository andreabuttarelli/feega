import { describe, expect, it } from 'vitest';
import { Centre, DEFAULT_EDITOR_MODE, EDITOR_OF, EditorMode, LeftPanel, MODES, RailIcon, RightPanel, SWITCH_LABEL, SWITCH_SHOWN, SwitchMode, TopBar, ViewRole, editorModeOf, modeAfterView, switchOf, tabsOfSwitch } from './editor-mode';
import { ViewKind } from './views';
import { Tab } from './tabs';

describe('editor mode', () => {
  it('opens on Design', () => {
    expect(DEFAULT_EDITOR_MODE).toBe(EditorMode.Design);
  });

  it.each(Object.values(EditorMode).filter((m) => m !== EditorMode.Flows))('restores a saved %s', (mode) => {
    expect(editorModeOf(mode)).toBe(mode);
  });

  it('does not restore Flows: its canvas is not open on load', () => {
    expect(editorModeOf(EditorMode.Flows)).toBe(EditorMode.Design);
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
    expect(SWITCH_SHOWN.map((m) => SWITCH_LABEL[m])).toEqual(['Design', 'Design system', 'Flows', 'CMS', 'Personas']);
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
    expect(panels(SwitchMode.Personas)).toEqual([LeftPanel.None, RightPanel.None]);
    expect(panels(SwitchMode.DesignSystem)).toEqual([LeftPanel.None, RightPanel.None]);
    expect(panels(SwitchMode.Changes)).toEqual([LeftPanel.Changes, RightPanel.Style]);
  });
});

describe('switching', () => {
  it.each(Object.values(EditorMode))('shows the %s mode on the rail under its own name', (mode) => {
    expect(switchOf(mode)).toBe(mode);
  });

  it('maps every switch back to its editor mode', () => {
    Object.values(SwitchMode).forEach((m) => expect(EDITOR_OF[m]).toBe(m));
  });
});

describe('the view on screen decides the mode', () => {
  it('turns Flows on whenever the Flows canvas is shown', () => {
    Object.values(EditorMode).forEach((m) => expect(modeAfterView(ViewKind.PagesCanvas, m)).toBe(EditorMode.Flows));
  });

  it.each([ViewKind.ComponentsCanvas, ViewKind.Focus])('puts %s under Design, never under CMS', (view) => {
    Object.values(EditorMode).forEach((m) => expect(modeAfterView(view, m)).toBe(EditorMode.Design));
  });

  it('keeps the mode the user picked while the editor page is shown', () => {
    expect(modeAfterView(ViewKind.Editor, EditorMode.Cms)).toBe(EditorMode.Cms);
    expect(modeAfterView(ViewKind.Editor, EditorMode.Personas)).toBe(EditorMode.Personas);
  });

  it('leaves Flows for Design when the editor page comes back', () => {
    expect(modeAfterView(ViewKind.Editor, EditorMode.Flows)).toBe(EditorMode.Design);
  });
});

describe('what each mode renders', () => {
  it('says the centre, the web view role and the right aside of every mode', () => {
    const row = (mode: SwitchMode) => [MODES[mode].centre, MODES[mode].view, MODES[mode].rightAside];

    expect(row(SwitchMode.Design)).toEqual([Centre.Page, ViewRole.Main, true]);
    expect(row(SwitchMode.Flows)).toEqual([Centre.Page, ViewRole.Main, true]);
    expect(row(SwitchMode.Cms)).toEqual([Centre.Cms, ViewRole.Preview, false]);
    expect(row(SwitchMode.Personas)).toEqual([Centre.Personas, ViewRole.Hidden, false]);
    expect(row(SwitchMode.DesignSystem)).toEqual([Centre.DesignSystem, ViewRole.Hidden, false]);
  });
});

describe('tabsOfSwitch', () => {
  it('keeps only Style in the right bar of Design and Changes', () => {
    expect(tabsOfSwitch(EditorMode.Design)).toEqual([Tab.Properties]);
    expect(tabsOfSwitch(EditorMode.Changes)).toEqual([Tab.Properties]);
  });

  it.each([EditorMode.Cms, EditorMode.Personas, EditorMode.Flows])('shows no tab in %s', (mode) => {
    expect(tabsOfSwitch(mode)).toEqual([]);
  });
});

describe('the top bar', () => {
  it('is full on every mode and git-only on the design system page, never absent', () => {
    const slim = Object.values(SwitchMode).filter((mode) => MODES[mode].topBar === TopBar.Git);

    expect(slim).toEqual([SwitchMode.DesignSystem]);
    expect(Object.values(SwitchMode).every((mode) => Object.values(TopBar).includes(MODES[mode].topBar))).toBe(true);
  });
});
