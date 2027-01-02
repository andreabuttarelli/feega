import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { chosenRow, placesOf, shownOf } from './project-places';

const project = (name: string, usedAt: number, where = Home.Computer): ProjectRow => ({ id: name, name, framework: null, activity: '1m', usedAt, by: null, where, live: false });
const chat = (id: string, project: string, updatedAt: number) => ({ id, project, updatedAt });
const on = (id: string, label = id) => ({ id, label, online: true });
const off = (id: string, label = id) => ({ id, label, online: false });

describe('where a new chat can run', () => {
  it('lists one computer with no project and its projects', () => {
    const places = placesOf({ chats: [chat('mac|1', 'shop', 9)], projects: [project('shop', 4), project('docs', 1)], linked: [on('mac', 'Studio Mac')], cloud: false });

    expect(places).toEqual([
      { label: 'Studio Mac', rows: [{ place: 'Studio Mac', computer: 'mac' }, { project: 'shop', place: 'Studio Mac', computer: 'mac' }, { project: 'docs', place: 'Studio Mac', computer: 'mac' }] }
    ]);
  });

  it('keeps an off computer and its projects pickable', () => {
    const places = placesOf({ chats: [], projects: [project('shop', 4)], linked: [off('mac', 'Studio Mac')], cloud: false });

    expect(places).toEqual([
      { label: 'Studio Mac, off', rows: [{ place: 'Studio Mac', computer: 'mac' }, { project: 'shop', place: 'Studio Mac', computer: 'mac' }] }
    ]);
  });

  it('with several computers picks whose chats name a project and puts the rest on a computer', () => {
    const linked = [off('old', 'Old Mac'), on('studio', 'Studio Mac')];
    const chats = [chat('old|1', 'shop', 1), chat('studio|2', 'shop', 5), chat('studio|3', 'site', 2)];

    const places = placesOf({ chats, projects: [project('shop', 1), project('site', 2), project('docs', 3)], linked, cloud: false });

    expect(places).toEqual([
      { label: 'Studio Mac', rows: [{ place: 'Studio Mac', computer: 'studio' }, { project: 'shop', place: 'Studio Mac', computer: 'studio' }, { project: 'site', place: 'Studio Mac', computer: 'studio' }] },
      { label: 'Old Mac, off', rows: [{ place: 'Old Mac', computer: 'old' }] },
      { label: 'On a computer', rows: [{ project: 'docs', place: null }] }
    ]);
  });

  it('never puts a Cloud project under a computer, even when an old chat names it', () => {
    const places = placesOf({ chats: [chat('mac|1', 'shop', 9)], projects: [project('shop', 4, Home.Cloud)], linked: [on('mac', 'Studio Mac')], cloud: false });

    expect(places).toEqual([
      { label: 'Studio Mac', rows: [{ place: 'Studio Mac', computer: 'mac' }] },
      { label: 'Feega Cloud', rows: [{ project: 'shop', place: 'Cloud' }] }
    ]);
  });

  it('offers no Cloud section when there is no Cloud space or project', () => {
    const places = placesOf({ chats: [], projects: [project('shop', 4)], linked: [on('mac', 'Studio Mac')], cloud: false });

    expect(places).toEqual([
      { label: 'Studio Mac', rows: [{ place: 'Studio Mac', computer: 'mac' }, { project: 'shop', place: 'Studio Mac', computer: 'mac' }] }
    ]);
  });

  it('offers no project in Cloud when the person has a Cloud space', () => {
    const places = placesOf({ chats: [], projects: [project('shop', 4, Home.Cloud)], linked: [], cloud: true });

    expect(places).toEqual([
      { label: 'Feega Cloud', rows: [{ place: 'Cloud' }, { project: 'shop', place: 'Cloud' }] }
    ]);
  });
});

describe('a long list of projects', () => {
  const rows = [{ place: 'Mac' }, ...['a', 'b', 'c', 'd', 'e'].map((project) => ({ project, place: 'Mac' }))];
  const names = (chosen?: string) => shownOf(rows, chosen).map((row) => ('project' in row ? row.project : undefined));

  it('shows the first three, so the next place stays in sight', () => {
    expect(names()).toEqual([undefined, 'a', 'b', 'c']);
  });

  it('keeps the chosen one in sight', () => {
    expect(names('e')).toEqual([undefined, 'a', 'b', 'c', 'e']);
  });

  it('never hides a single project', () => {
    expect(shownOf(rows.slice(0, 5), undefined)).toHaveLength(5);
  });
});

describe('the computer picked for a new chat', () => {
  const places = placesOf({ chats: [chat('mac|1', 'shop', 9), chat('pc|1', 'site', 8)], projects: [project('shop', 4), project('site', 2)], linked: [on('mac'), on('pc')], cloud: true });
  const both = placesOf({ chats: [], projects: [], linked: [on('mac'), on('pc')], cloud: false });

  it('can be either of two linked computers, also with no project', () => {
    expect(places.flatMap((section) => section.rows).filter((row) => row.project === undefined).map((row) => row.place)).toEqual(['mac', 'pc', 'Cloud']);
    expect(both.flatMap((section) => section.rows).map((row) => row.computer)).toEqual(['mac', 'pc']);
  });

  it('stays the one picked, not the first with that name', () => {
    expect(chosenRow(both, { computer: 'pc', inCloud: false })?.computer).toBe('pc');
  });

  it('is the first when none was picked', () => {
    expect(chosenRow(both, { inCloud: false })?.computer).toBe('mac');
    expect(chosenRow(places, { project: 'site', inCloud: false })?.computer).toBe('pc');
    expect(chosenRow(places, { inCloud: true })?.place).toBe('Cloud');
  });

  it('never keeps a project the picked computer does not have', () => {
    expect(chosenRow(places, { project: 'site', computer: 'mac', inCloud: false })).toBeUndefined();
  });
});
