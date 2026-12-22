import { describe, expect, it } from 'vitest';
import { ANY_COLLECTION, Collection, PAGE_CATEGORY, PRO_DIR, libraryListings, loadItems, loadPages } from '../../../packages/library/src/index';
import { SOURCES } from '../../../packages/plugin-registry/src/registry';
import { shellUrlAllowed } from './shell-links';
import { MARKETPLACE_PLUGINS, componentItems } from './marketplace';

const manifests = libraryListings([...loadItems(), ...loadItems(PRO_DIR)], loadPages());
const components = componentItems(manifests, ANY_COLLECTION);

describe('marketplace', () => {
  it('lists every plugin in the registry', () => {
    expect(MARKETPLACE_PLUGINS.map((plugin) => plugin.id)).toEqual(SOURCES.map((source) => source.id));
  });

  it('lists every library component, free and pro', () => {
    expect(components.length).toBe(loadItems().length + loadItems(PRO_DIR).length + loadPages().length);
  });

  it('lists composed pages labelled as pages', () => {
    const landing = components.find((item) => item.id === 'landing')!;
    const glitch = components.find((item) => item.id === 'glitch-landing')!;
    expect(landing.byline).toBe(PAGE_CATEGORY);
    expect(landing.live).toBeDefined();
    expect(glitch.tier).toBe('pro');
    expect(glitch.live).toBe('https://oh.feega.app/api/v1/library/pro/glitch-landing/preview');
    expect(componentItems(manifests, Collection.Glitch).map((item) => item.id)).toContain('glitch-landing');
    expect(componentItems(manifests, Collection.Feega).map((item) => item.id)).toContain('landing');
  });

  it('opens every plugin and component page on the site', () => {
    for (const item of [...MARKETPLACE_PLUGINS, ...components]) {
      expect(shellUrlAllowed(item.url)).toBe(true);
    }
  });

  it('shows every component live, pro ones from the public preview', () => {
    for (const item of components) {
      expect(item.live).toBeDefined();
      expect(item.live?.includes('/library/pro/')).toBe(item.tier === 'pro');
    }
    for (const item of components) {
      expect(shellUrlAllowed(item.live as string)).toBe(true);
    }
  });

  it('keeps the components of the chosen collection', () => {
    const ofCollection = (collection: Collection) => manifests.filter((manifest) => manifest.collection === collection).map((manifest) => manifest.id).sort();
    expect(componentItems(manifests, Collection.RetroDesktop).map((item) => item.id).sort()).toEqual(ofCollection(Collection.RetroDesktop));
    expect(componentItems(manifests, Collection.Feega).map((item) => item.id).sort()).toEqual(ofCollection(Collection.Feega));
    expect(ofCollection(Collection.RetroDesktop).length).toBeGreaterThan(0);
  });

  it('refuses other site pages', () => {
    expect(shellUrlAllowed('https://www.feega.app/pricing')).toBe(false);
    expect(shellUrlAllowed('https://www.feega.app.evil.example/plugins/x')).toBe(false);
  });
});
