import { describe, expect, it } from 'vitest';
import { AppCategory, type AppToolkit } from '../host/apps-view';
import { CHIPS, connectedLabel, sectionsOf } from './connectors-copy';

const app = (slug: string, over: Partial<AppToolkit> = {}): AppToolkit => ({ slug, name: slug, description: '', logo: null, category: AppCategory.More, recommended: false, connected: false, ...over });

describe('connector chips', () => {
  it('offers All, Productivity, Communication, Design & media, Analytics and More', () => {
    expect(CHIPS.map((chip) => chip.label)).toEqual(['All', 'Productivity', 'Communication', 'Design & media', 'Analytics', 'More']);
  });
});

describe('connector sections', () => {
  const apps = [app('notion', { recommended: true }), app('zapier'), app('slack', { recommended: true })];

  it('puts the recommended apps first and the rest after, with no filter', () => {
    const sections = sectionsOf(apps, { search: '', category: AppCategory.All });

    expect(sections.map((section) => [section.title, section.apps.map((a) => a.slug)])).toEqual([
      ['Recommended', ['notion', 'slack']],
      ['All apps', ['zapier']]
    ]);
  });

  it('shows one flat list while searching or filtering', () => {
    expect(sectionsOf(apps, { search: 'n', category: AppCategory.All })).toEqual([{ title: null, apps }]);
    expect(sectionsOf(apps, { search: '', category: AppCategory.Analytics })).toEqual([{ title: null, apps }]);
  });

  it('shows nothing when there are no apps', () => {
    expect(sectionsOf([], { search: '', category: AppCategory.All })).toEqual([]);
  });
});

describe('connected label', () => {
  it('counts the connected apps', () => {
    expect(connectedLabel([app('a', { connected: true }), app('b'), app('c', { connected: true })])).toBe('2 connected');
    expect(connectedLabel([])).toBe('0 connected');
  });
});
