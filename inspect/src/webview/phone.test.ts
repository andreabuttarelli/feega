import { describe, expect, it } from 'vitest';
import { Layout, SheetKind, NavTab, closeTop, layoutOf, openSheet, pageNameOf, saveLineOf, headerLineOf, SaveLine, sheetAfterDrag, Sheet } from './phone';

describe('layoutOf', () => {
  it('a width up to 600 is the phone', () => {
    expect(layoutOf({ width: 390, height: 844, coarse: true })).toBe(Layout.Phone);
    expect(layoutOf({ width: 600, height: 900, coarse: false })).toBe(Layout.Phone);
  });

  it('from 601 px the desktop stays, tablet included', () => {
    expect(layoutOf({ width: 601, height: 900, coarse: true })).toBe(Layout.Desktop);
    expect(layoutOf({ width: 820, height: 1180, coarse: true })).toBe(Layout.Desktop);
  });

  it('a phone on its side is still the phone', () => {
    expect(layoutOf({ width: 844, height: 390, coarse: true })).toBe(Layout.Phone);
    expect(layoutOf({ width: 932, height: 430, coarse: true })).toBe(Layout.Phone);
  });

  it('a short desktop window with a mouse is not a phone', () => {
    expect(layoutOf({ width: 900, height: 420, coarse: false })).toBe(Layout.Desktop);
  });

  it('an unmeasured window is the desktop', () => {
    expect(layoutOf({ width: 0, height: 0, coarse: true })).toBe(Layout.Desktop);
  });
});

describe('pageNameOf', () => {
  it('the root is home', () => {
    expect(pageNameOf('/')).toBe('home');
    expect(pageNameOf('')).toBe('home');
  });

  it('drops the slashes, the query and the hash', () => {
    expect(pageNameOf('/pricing')).toBe('pricing');
    expect(pageNameOf('/pricing/?plan=pro#top')).toBe('pricing');
  });

  it('keeps nested paths readable', () => {
    expect(pageNameOf('/blog/launch-post')).toBe('blog / launch-post');
  });
});

describe('headerLineOf', () => {
  it('says nothing under the page name unless saving failed', () => {
    expect(Object.values(SaveLine).map(headerLineOf)).toEqual([null, null, null, SaveLine.Failed]);
  });
});

describe('saveLineOf', () => {
  it('says saved when nothing is wrong', () => {
    expect(saveLineOf({ problem: false, pending: false })).toBe(SaveLine.Saved);
  });

  it('says saving while a change is on its way', () => {
    expect(saveLineOf({ problem: false, pending: true })).toBe(SaveLine.Saving);
  });

  it('a problem wins over a pending change', () => {
    expect(saveLineOf({ problem: true, pending: true })).toBe(SaveLine.Failed);
  });

  it('says not saved yet while a question about a change waits, never saved', () => {
    expect(saveLineOf({ problem: false, pending: false, asking: true })).toBe(SaveLine.NotYet);
    expect(saveLineOf({ problem: false, pending: true, asking: true })).toBe(SaveLine.NotYet);
  });

  it('keeps a problem above the question', () => {
    expect(saveLineOf({ problem: true, pending: false, asking: true })).toBe(SaveLine.Failed);
  });
});

describe('the sheet stack', () => {
  it('opens a sheet on top', () => {
    expect(openSheet([], SheetKind.Project)).toEqual([SheetKind.Project]);
  });

  it('opening the sheet already on top changes nothing', () => {
    expect(openSheet([SheetKind.Project], SheetKind.Project)).toEqual([SheetKind.Project]);
  });

  it('opening one that is lower brings it back to the top', () => {
    expect(openSheet([SheetKind.Project, SheetKind.More], SheetKind.Project)).toEqual([SheetKind.More, SheetKind.Project]);
  });

  it('back closes the top sheet only', () => {
    expect(closeTop([SheetKind.Project, SheetKind.More])).toEqual([SheetKind.Project]);
    expect(closeTop([])).toEqual([]);
  });
});

describe('the bottom bar', () => {
  it('has Feego in the middle', () => {
    expect(Object.values(NavTab)).toEqual([NavTab.Pages, NavTab.Boards, NavTab.Feego, NavTab.Flows, NavTab.More]);
  });
});

describe('sheetAfterDrag', () => {
  it('a long pull down closes it', () => {
    expect(sheetAfterDrag(120)).toBe(Sheet.Closed);
  });

  it('a short one keeps it open', () => {
    expect(sheetAfterDrag(20)).toBe(Sheet.Open);
  });
});
