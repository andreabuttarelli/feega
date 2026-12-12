import { describe, expect, it } from 'vitest';
import type { Contribution } from '@feega/plugin-api/manifest';
import { LIBRARY_ID, insertMenu, moreMenu } from './add-menu';
import { ADD_ITEMS, type MenuItem } from './structure-menu';

const entry = (plugin: string, e: Contribution) => ({ plugin, entry: e, owns: [] });

const BUILT_IN = [
  entry('feega.blobs', { id: 'add', title: 'Blob' }),
  entry('feega.mesh-gradient', { id: 'insert', title: 'Mesh gradient' }),
  entry('feega.object-3d', { id: 'shape:cube', title: 'Cube', category: '3D object' }),
  entry('feega.shadergradient', { id: 'insert', title: 'ShaderGradient' }),
  entry('feega.lucide-icons', { id: 'icon', title: 'Lucide icon' }),
  entry('feega.brand-logos', { id: 'logo', title: 'Brand logo' }),
  entry('feega.gradient-presets', { id: 'gradient', title: 'Gradient preset' }),
  entry('feega.phosphor-icons', { id: 'icon', title: 'Phosphor icon' }),
  entry('feega.heroicons', { id: 'icon', title: 'Heroicon' })
];

const labels = (items: MenuItem[]) => items.map((item) => (item.heading ? `# ${item.label}` : item.label));

describe('moreMenu', () => {
  it('groups the built-in plugins into Graphics and Icons & logos, with consistent names', () => {
    expect(labels(moreMenu([], BUILT_IN))).toEqual(['# Graphics', '3D object', 'Blob', 'Mesh gradient', 'ShaderGradient', 'Gradient presets', '# Icons & logos', 'Lucide icons', 'Phosphor icons', 'Heroicons', 'Brand logos']);
  });

  it('repeats none of the toolbar elements and has no Library item', () => {
    const ids = moreMenu([], BUILT_IN).map((item) => item.id);

    expect(ids.filter((id) => ADD_ITEMS.some((item) => item.id === id))).toEqual([]);
    expect(labels(moreMenu([], BUILT_IN))).not.toContain('Library');
  });

  it('keeps 3D object as a submenu', () => {
    const object = moreMenu([], BUILT_IN).find((item) => item.label === '3D object');

    expect(object?.items?.map((item) => item.label)).toEqual(['Cube']);
  });

  it('puts a plugin it does not know under Plugins, last', () => {
    expect(labels(moreMenu([], [...BUILT_IN, entry('someone.stars', { id: 'x', title: 'Stars' })])).slice(-2)).toEqual(['# Plugins', 'Stars']);
  });

  it('shows the base items first, without a heading', () => {
    expect(labels(moreMenu([{ id: 'add-item', label: 'Add item' }], BUILT_IN)).slice(0, 2)).toEqual(['Add item', '# Graphics']);
  });

  it('drops a section that has no items', () => {
    expect(labels(moreMenu([], [BUILT_IN[1]]))).toEqual(['# Graphics', 'Mesh gradient']);
  });
});

describe('the insert menu', () => {
  it('lists the quick elements, then the library, then the plugin sections', () => {
    const items = insertMenu({ canAdd: true, base: [], contributed: BUILT_IN });

    expect(labels(items).slice(0, ADD_ITEMS.length + 1)).toEqual([...ADD_ITEMS.map((item) => item.label), 'Library']);
    expect(labels(items)).toContain('# Graphics');
  });

  it('keeps the library reachable when nothing is selected', () => {
    const items = insertMenu({ canAdd: false, base: [], contributed: BUILT_IN });

    expect(items.find((item) => item.id === LIBRARY_ID)?.disabled).toBeUndefined();
    expect(items.filter((item) => ADD_ITEMS.some((quick) => quick.id === item.id)).every((item) => item.disabled)).toBe(true);
  });
});
