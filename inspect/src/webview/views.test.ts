import { describe, expect, it } from 'vitest';
import { Embedding, Chrome, FocusControl, HostKind, Presentation, VIEWS, ViewKind, barControlsOf, chromeOf, presentationOf, SettingsRoute, settingsRouteOf, shellTabsOf, isFlowsKey, rowTabsOf, shellTitleOf, tabsOf, inEditorTab, projectTabOn, rowShownOf, besideOf } from './views';
import { TabRow } from '../messages';

const NONE = { focus: null, components: false };

describe('the view registry', () => {
  it('describes every view with a title, an icon and whether it closes', () => {
    for (const kind of Object.values(ViewKind)) {
      expect(VIEWS[kind].icon).toBeTruthy();
      expect(VIEWS[kind].title('Card')).toBeTruthy();
    }
  });

  it('never closes the editor', () => {
    expect(VIEWS[ViewKind.Editor].closable).toBe(false);
  });

  it('titles a focus view after its component', () => {
    expect(VIEWS[ViewKind.Focus].title('Card')).toBe('Card');
  });
});

describe('tabsOf', () => {
  it('is only the editor when nothing else is open', () => {
    expect(tabsOf(NONE, ViewKind.Editor).map((t) => t.kind)).toEqual([ViewKind.Editor]);
  });

  it('has no tab for Flows, which the mode switch holds', () => {
    expect(tabsOf(NONE, ViewKind.PagesCanvas).map((t) => t.kind)).not.toContain(ViewKind.PagesCanvas);
  });

  it('opens a focused component in the editor tab, not a tab of its own', () => {
    expect(tabsOf({ focus: 'Card', components: false }, ViewKind.Focus).map((t) => t.kind)).toEqual([ViewKind.Editor]);
  });

  it('lists the components canvas after the editor', () => {
    expect(tabsOf({ focus: 'Card', components: true }, ViewKind.Editor).map((t) => t.kind)).toEqual([ViewKind.Editor, ViewKind.ComponentsCanvas]);
  });

  it('titles the components canvas', () => {
    const tab = tabsOf({ focus: null, components: true }, ViewKind.ComponentsCanvas)[1];
    expect(tab).toMatchObject({ title: 'Components canvas', closable: true, active: true });
  });

  it('marks exactly the shown view as active', () => {
    const tabs = tabsOf({ focus: 'Card', components: true }, ViewKind.ComponentsCanvas);
    expect(tabs.filter((t) => t.active).map((t) => t.kind)).toEqual([ViewKind.ComponentsCanvas]);
  });

  it('keeps the editor tab active while a component is focused in it', () => {
    const tabs = tabsOf({ focus: 'Card', components: false }, ViewKind.Focus);
    expect(tabs.map((t) => [t.kind, t.active])).toEqual([[ViewKind.Editor, true]]);
  });
});

describe('presentationOf', () => {
  it('draws a tab row above the editor in the browser', () => {
    expect(presentationOf(HostKind.Browser)).toBe(Presentation.TopRow);
  });

  it('hands the tabs to the window of the desktop app', () => {
    expect(presentationOf(HostKind.Desktop)).toBe(Presentation.ShellTabs);
  });

  it('draws a tab row above the editor in VS Code until each view gets its own panel', () => {
    expect(presentationOf(HostKind.VsCode)).toBe(Presentation.TopRow);
  });
});

describe('rowTabsOf', () => {
  it('names the first tab after the project, like the desktop window', () => {
    const tabs = tabsOf({ focus: 'Card', components: true }, ViewKind.Editor);
    expect(rowTabsOf('react-css', tabs).map((t) => t.title)).toEqual(['react-css', 'Components canvas']);
  });

  it('is one tab for a project with nothing else open', () => {
    expect(rowTabsOf('react-css', tabsOf(NONE, ViewKind.Editor))).toHaveLength(1);
  });

  it('keeps the active flag and the closable flag', () => {
    const tabs = rowTabsOf('react-css', tabsOf({ focus: null, components: true }, ViewKind.ComponentsCanvas));
    expect(tabs.map((t) => [t.active, t.closable])).toEqual([[false, false], [true, true]]);
  });
});

describe('shell tabs', () => {
  it('leaves the editor to the project tab', () => {
    const tabs = tabsOf({ focus: 'Card', components: true }, ViewKind.Editor);
    expect(shellTabsOf(tabs).map((t) => t.id)).toEqual([ViewKind.ComponentsCanvas]);
  });

  it('names a view after its project', () => {
    expect(shellTitleOf('traidue.com', 'Flows')).toBe('traidue.com · Flows');
  });
});

describe('barControlsOf', () => {
  it('puts zoom, scheme and the transparent canvas on the bottom bar of a focus view', () => {
    expect(barControlsOf(ViewKind.Focus)).toEqual([FocusControl.Zoom, FocusControl.Transparent]);
  });

  it.each([ViewKind.Editor, ViewKind.PagesCanvas, ViewKind.ComponentsCanvas])('adds nothing to the bottom bar of %s', (kind) => {
    expect(barControlsOf(kind)).toEqual([]);
  });
});

describe('chromeOf', () => {
  it.each([ViewKind.PagesCanvas, ViewKind.ComponentsCanvas])('leaves only the canvas in %s', (kind) => {
    expect(chromeOf(kind)).toBe(Chrome.Bare);
  });

  it.each([ViewKind.Editor, ViewKind.Focus])('keeps every panel in %s', (kind) => {
    expect(chromeOf(kind)).toBe(Chrome.Full);
  });

  it('says it for every view', () => {
    for (const kind of Object.values(ViewKind)) {
      expect(Object.values(Chrome)).toContain(VIEWS[kind].chrome);
    }
  });
});

describe('settingsRouteOf', () => {
  it('sends the Desktop host to its own Settings page and keeps submenus elsewhere', () => {
    expect(settingsRouteOf(HostKind.Desktop)).toBe(SettingsRoute.DesktopPage);
    expect(settingsRouteOf(HostKind.Browser)).toBe(SettingsRoute.Submenus);
    expect(settingsRouteOf(HostKind.VsCode)).toBe(SettingsRoute.Submenus);
  });
});

describe('inEditorTab', () => {
  it('keeps the project tab on while a component is in focus', () => {
    expect(inEditorTab(ViewKind.Editor)).toBe(true);
    expect(inEditorTab(ViewKind.Focus)).toBe(true);
    expect(inEditorTab(ViewKind.PagesCanvas)).toBe(false);
  });
});

describe('rowShownOf', () => {
  const alone = tabsOf(NONE, ViewKind.Editor);
  const several = tabsOf({ focus: null, components: true }, ViewKind.Editor);

  it('never draws a row holding the editor tab alone', () => {
    expect(rowShownOf(Presentation.TopRow, TabRow.Shown, alone, Embedding.Standalone)).toBe(false);
  });

  it('draws the row once another view is there', () => {
    expect(rowShownOf(Presentation.TopRow, TabRow.Shown, several, Embedding.Standalone)).toBe(true);
  });

  it('stays hidden when the host hides it', () => {
    expect(rowShownOf(Presentation.TopRow, TabRow.Hidden, several, Embedding.Standalone)).toBe(false);
  });

  it('stays hidden when the shell draws the tabs', () => {
    expect(rowShownOf(Presentation.ShellTabs, TabRow.Shown, several, Embedding.Standalone)).toBe(false);
  });

  it('stays hidden inside Cloud, which draws its own bar', () => {
    expect(rowShownOf(Presentation.TopRow, TabRow.Shown, several, Embedding.Cloud)).toBe(false);
  });
});

describe('isFlowsKey', () => {
  const press = (over = {}) => ({ key: 'g', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over });

  it('is the plain letter G', () => {
    expect(isFlowsKey(press())).toBe(true);
    expect(isFlowsKey(press({ key: 'G' }))).toBe(true);
  });

  it('leaves the shortcuts that use G with a modifier alone', () => {
    expect(isFlowsKey(press({ metaKey: true }))).toBe(false);
    expect(isFlowsKey(press({ ctrlKey: true }))).toBe(false);
    expect(isFlowsKey(press({ shiftKey: true, metaKey: true }))).toBe(false);
    expect(isFlowsKey(press({ key: 'f' }))).toBe(false);
  });
});

describe('besideOf', () => {
  it('keeps the side bars next to Flows only', () => {
    expect(besideOf(ViewKind.PagesCanvas)).toBe(true);
    expect([ViewKind.Editor, ViewKind.ComponentsCanvas, ViewKind.Focus].map(besideOf)).toEqual([false, false, false]);
  });
});

describe('projectTabOn', () => {
  it('keeps the active project tab on in every view', () => {
    for (const kind of Object.values(ViewKind)) {
      expect(projectTabOn(true, kind)).toBe(true);
    }
  });

  it('leaves an inactive project tab off', () => {
    for (const kind of Object.values(ViewKind)) {
      expect(projectTabOn(false, kind)).toBe(false);
    }
  });
});
