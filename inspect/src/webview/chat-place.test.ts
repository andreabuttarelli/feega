import { describe, expect, it } from 'vitest';
import { CLOUD_NOTE, CLOUD_SECTION, FIRST_PROJECTS, NO_PROJECT, OTHER_PROJECTS, OWN_NOTE, PlaceRowKind, PlaceWhere, desktopSections, firstChoice, isChosen, placeLabel, placesOf, projectCountOf, shownOf, type PlaceRow } from './chat-place';

const project = (key: string, name: string) => ({ key, name, icon: null });

describe('where a new chat runs', () => {
  it('groups the computer first and Feega Cloud second', () => {
    const sections = placesOf({
      computer: 'Mac',
      projects: [project('tab-1', 'shop'), project('/work/docs', 'docs')],
      cloud: [{ id: 'p1', name: 'cloud-site' }],
      signedIn: true
    });

    expect(sections.map((section) => section.label)).toEqual(['Mac', CLOUD_SECTION]);
    expect(sections[0].rows).toEqual([
      { kind: PlaceRowKind.Free, where: PlaceWhere.Computer, note: OWN_NOTE },
      { kind: PlaceRowKind.Project, where: PlaceWhere.Computer, key: 'tab-1', name: 'shop', icon: null },
      { kind: PlaceRowKind.Project, where: PlaceWhere.Computer, key: '/work/docs', name: 'docs', icon: null },
      { kind: PlaceRowKind.Folder }
    ]);
    expect(sections[1].rows).toEqual([
      { kind: PlaceRowKind.Free, where: PlaceWhere.Cloud, note: CLOUD_NOTE },
      { kind: PlaceRowKind.Project, where: PlaceWhere.Cloud, key: 'p1', name: 'cloud-site', icon: null }
    ]);
  });

  it('offers one way into Cloud when signed out or without Cloud projects', () => {
    const out = placesOf({ computer: 'Mac', projects: [], cloud: [], signedIn: false });
    const empty = placesOf({ computer: 'Mac', projects: [], cloud: [], signedIn: true });

    expect(out[1].rows).toEqual([{ kind: PlaceRowKind.SignIn }]);
    expect(empty[1].rows).toEqual([{ kind: PlaceRowKind.Plans }]);
  });

  it('starts on the project in view, and on No project when there is none', () => {
    const shop = project('tab-1', 'shop');
    const rows = placesOf({ computer: 'Mac', projects: [shop], cloud: [], signedIn: false })[0].rows;

    expect(firstChoice(shop)).toEqual({ where: PlaceWhere.Computer, key: 'tab-1', name: 'shop' });
    expect(firstChoice()).toEqual({ where: PlaceWhere.Computer });
    expect(isChosen(rows[1], firstChoice(shop))).toBe(true);
    expect(isChosen(rows[0], firstChoice(shop))).toBe(false);
    expect(isChosen(rows[0], firstChoice())).toBe(true);
    expect(placeLabel(undefined, 'Mac')).toBe(`${NO_PROJECT}, Mac`);
    expect(placeLabel('shop', 'Mac')).toBe('shop, Mac');
  });

  it('shows five projects before Show all and keeps the chosen project in sight', () => {
    const rows: PlaceRow[] = [
      { kind: PlaceRowKind.Free, where: PlaceWhere.Computer, note: OWN_NOTE },
      ...Array.from({ length: FIRST_PROJECTS + 2 }, (_, at) => ({ kind: PlaceRowKind.Project as const, where: PlaceWhere.Computer, key: `p${at}`, name: `p${at}`, icon: null })),
      { kind: PlaceRowKind.Folder }
    ];

    expect(shownOf(rows, undefined).flatMap((row) => (row.kind === PlaceRowKind.Project ? [row.key] : []))).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(shownOf(rows, 'p6').flatMap((row) => (row.kind === PlaceRowKind.Project ? [row.key] : []))).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p6']);
    expect(projectCountOf(rows)).toBe(FIRST_PROJECTS + 2);
  });

  it('draws no Cloud place until the desktop can open one with the draft', () => {
    const sections = placesOf({ computer: 'Mac', projects: [], cloud: [{ id: 'p1', name: 'docs' }], signedIn: true });
    const out = placesOf({ computer: 'Mac', projects: [], cloud: [], signedIn: false });

    expect(desktopSections(sections).map((section) => section.label)).toEqual(['Mac']);
    expect(desktopSections(out).map((section) => section.rows[0].kind)).toEqual([PlaceRowKind.Free, PlaceRowKind.SignIn]);
  });

  it('lists the selected projects first and the others under other projects', () => {
    const sections = placesOf({
      computer: 'Mac',
      projects: [project('tab-1', 'shop'), project('tab-2', 'blog'), project('tab-3', 'docs')],
      cloud: [],
      signedIn: false,
      selected: ['tab-3', 'tab-1']
    });

    expect(sections.map((section) => section.label)).toEqual(['Mac', OTHER_PROJECTS, CLOUD_SECTION]);
    expect(sections[0].rows.flatMap((row) => (row.kind === PlaceRowKind.Project ? [row.key] : []))).toEqual(['tab-1', 'tab-3']);
    expect(sections[1].rows.flatMap((row) => (row.kind === PlaceRowKind.Project ? [row.key] : []))).toEqual(['tab-2']);
  });
});
