import { describe, expect, it } from 'vitest';
import { Centre, DEFAULT_EDITOR_MODE, Door, boardUpAt, placeAfter, savedPlace, showsBoard, EDITOR_OF, EditorMode, LeftPanel, MODES, RailIcon, RightPanel, SWITCH_LABEL, SWITCH_SHOWN, SwitchMode, TopBar, ViewRole, editorModeOf, landingOfPick, modeAfterView, switchOf, tabsOfSwitch, tipOf } from './editor-mode';
import { ViewKind } from './views';
import { Tab } from './tabs';

describe('editor mode', () => {
  it('opens on the page editor', () => {
    expect(DEFAULT_EDITOR_MODE).toBe(EditorMode.Design);
  });

  it.each(Object.values(EditorMode))('restores a saved %s', (mode) => {
    expect(editorModeOf(mode)).toBe(mode);
  });

  it.each(['content'])('opens a %s mode saved before CMS in CMS', (saved) => {
    expect(editorModeOf(saved)).toBe(EditorMode.Cms);
  });

  it.each([undefined, '', 'navigate', 'Content'])('falls back to the page editor for %j', (saved) => {
    expect(editorModeOf(saved)).toBe(EditorMode.Design);
  });
});

describe('the mode table', () => {
  it('has one row per mode', () => {
    expect(Object.keys(MODES).sort()).toEqual(Object.values(SwitchMode).sort());
  });

  it('shows the modes in the order of the rail', () => {
    expect(SWITCH_SHOWN.map((m) => SWITCH_LABEL[m])).toEqual(['Editor', 'Flows', 'Boards', 'Design system', 'Data']);
  });

  it('gives every mode its own icon', () => {
    const icons = Object.values(MODES).map((spec) => spec.icon);

    expect(new Set(icons).size).toBe(Object.values(RailIcon).length);
  });

  it('says which panels each mode shows', () => {
    const panels = (mode: SwitchMode) => [MODES[mode].left, MODES[mode].right];

    expect(panels(SwitchMode.Design)).toEqual([LeftPanel.Editor, RightPanel.Style]);
    expect(panels(SwitchMode.Flows)).toEqual([LeftPanel.Flows, RightPanel.Style]);
    expect(panels(SwitchMode.Boards)).toEqual([LeftPanel.Boards, RightPanel.Style]);
    expect(panels(SwitchMode.Cms)).toEqual([LeftPanel.Collections, RightPanel.Preview]);
    expect(panels(SwitchMode.DesignSystem)).toEqual([LeftPanel.None, RightPanel.None]);
    expect(panels(SwitchMode.Data)).toEqual([LeftPanel.Tables, RightPanel.None]);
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
  it('turns Flows on when the canvas is shown from any place but Boards', () => {
    Object.values(EditorMode)
      .filter((m) => m !== EditorMode.Boards)
      .forEach((m) => expect(modeAfterView(ViewKind.PagesCanvas, m)).toBe(EditorMode.Flows));
  });

  it('keeps Boards while the canvas is shown', () => {
    expect(modeAfterView(ViewKind.PagesCanvas, EditorMode.Boards)).toBe(EditorMode.Boards);
  });

  it('turns Design on when the canvas is focused on one page', () => {
    Object.values(EditorMode).forEach((m) => expect(modeAfterView(ViewKind.PagesCanvas, m, true)).toBe(EditorMode.Design));
  });

  it('lands the Design mode on the canvas', () => {
    expect(MODES[SwitchMode.Design].lands).toBe(ViewKind.PagesCanvas);
  });

  it.each([ViewKind.ComponentsCanvas, ViewKind.Focus])('puts %s under Design, never under CMS', (view) => {
    Object.values(EditorMode).forEach((m) => expect(modeAfterView(view, m)).toBe(EditorMode.Design));
  });

  it('keeps the mode the user picked while the editor page is shown', () => {
    expect(modeAfterView(ViewKind.Editor, EditorMode.Cms)).toBe(EditorMode.Cms);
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
    expect(row(SwitchMode.DesignSystem)).toEqual([Centre.DesignSystem, ViewRole.Hidden, false]);
    expect(row(SwitchMode.Data)).toEqual([Centre.Data, ViewRole.Hidden, false]);
  });
});

describe('tabsOfSwitch', () => {
  it('keeps only Style in the right bar of Design and Changes', () => {
    expect(tabsOfSwitch(EditorMode.Design)).toEqual([Tab.Properties]);
    expect(tabsOfSwitch(EditorMode.Changes)).toEqual([Tab.Properties]);
  });

  it.each([EditorMode.Cms, EditorMode.Data])('shows no tab in %s', (mode) => {
    expect(tabsOfSwitch(mode)).toEqual([]);
  });
});

describe('the top bar', () => {
  it('is full on every mode and git-only on the design system, data and designs pages, never absent', () => {
    const slim = Object.values(SwitchMode).filter((mode) => MODES[mode].topBar === TopBar.Git);

    expect(slim).toEqual([SwitchMode.DesignSystem, SwitchMode.Data, SwitchMode.Designs]);
    expect(Object.values(SwitchMode).every((mode) => Object.values(TopBar).includes(MODES[mode].topBar))).toBe(true);
  });
});

describe('picking a mode before the routes are listed', () => {
  it('keeps Design on the page the preview shows when no route is listed', () => {
    expect(landingOfPick(SwitchMode.Design, null, '/')).toBe('/');
  });

  it('focuses the page of Design when its route is already known', () => {
    expect(landingOfPick(SwitchMode.Design, '/about', '/')).toBe('/about');
  });

  it('says in each tooltip where it leads', () => {
    expect(tipOf(SwitchMode.Flows)).toBe('Flows');
    expect(tipOf(SwitchMode.Boards)).toBe('Boards');
    expect(tipOf(SwitchMode.Data)).toBe('Data');
  });

  it('shows the Flows map with no page focused', () => {
    expect(landingOfPick(SwitchMode.Flows, '/about', '/')).toBeNull();
    expect(landingOfPick(SwitchMode.Data, null, '/')).toBeNull();
  });
});

describe('what the main area shows at each place', () => {
  it.each(Object.values(EditorMode))('shows a board in %s only in Boards', (mode) => {
    expect(showsBoard(mode)).toBe(mode === EditorMode.Boards);
  });

  it.each(Object.values(EditorMode))('shows no board in %s when none is open', (mode) => {
    expect(boardUpAt(mode, null)).toBe(false);
  });

  it.each(Object.values(EditorMode).filter((from) => from !== EditorMode.Boards).flatMap((from) => [null, '/pricing'].map((page) => [from, page] as const)))('opens Flows, not the editor, when Flows is picked in %s with %s focused', (from, page) => {
    const focused = landingOfPick(SwitchMode.Flows, page, '/');
    const place = modeAfterView(MODES[SwitchMode.Flows].lands, from, focused !== null);

    expect(place).toBe(EditorMode.Flows);
    expect(boardUpAt(place, null)).toBe(false);
  });

  it.each(Object.values(EditorMode).flatMap((from) => Object.values(EditorMode).map((to) => [from, to] as const)))('from %s to %s a board open stays up only in Boards', (_from, to) => {
    expect(boardUpAt(to, 'box')).toBe(to === EditorMode.Boards);
  });
});

describe('every entry leads where it says', () => {
  const places = Object.values(EditorMode);

  it.each(places.flatMap((from) => [true, false].map((open) => [from, open] as const)))('from %s with a board open %s', (from, open) => {
    const here = { place: from, board: open ? 'box' : null };

    expect(placeAfter(Door.Editor, here)).toBe(EditorMode.Design);
    expect(placeAfter(Door.Flows, here)).toBe(EditorMode.Flows);
    expect(placeAfter(Door.Boards, here)).toBe(EditorMode.Boards);
    expect(placeAfter(Door.Board, here)).toBe(EditorMode.Boards);
    expect(placeAfter(Door.Flow, here)).toBe(EditorMode.Flows);
    expect(placeAfter(Door.DesignSystem, here)).toBe(EditorMode.DesignSystem);
    expect(placeAfter(Door.Data, here)).toBe(EditorMode.Data);
  });

  it('opens an old saved Flows place with a board on Boards', () => {
    expect(savedPlace(EditorMode.Flows, 'box')).toBe(EditorMode.Boards);
    expect(savedPlace(EditorMode.Flows, null)).toBe(EditorMode.Flows);
    expect(savedPlace(EditorMode.Design, 'box')).toBe(EditorMode.Design);
  });
});
