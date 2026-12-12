import type { Contributed } from '@feega/plugin-api/host';
import { addMenuItems } from './plugin-menus';
import { ADD_ITEMS, type MenuItem } from './structure-menu';

export enum AddSection {
  Graphics = 'Graphics',
  Icons = 'Icons & logos',
  Plugins = 'Plugins'
}

type Placement = { section: AddSection; label?: string };

const PLACEMENTS: Record<string, Placement> = {
  'feega.object-3d': { section: AddSection.Graphics },
  'feega.blobs': { section: AddSection.Graphics },
  'feega.mesh-gradient': { section: AddSection.Graphics },
  'feega.shadergradient': { section: AddSection.Graphics },
  'feega.gradient-presets': { section: AddSection.Graphics, label: 'Gradient presets' },
  'feega.lucide-icons': { section: AddSection.Icons, label: 'Lucide icons' },
  'feega.phosphor-icons': { section: AddSection.Icons, label: 'Phosphor icons' },
  'feega.heroicons': { section: AddSection.Icons, label: 'Heroicons' },
  'feega.brand-logos': { section: AddSection.Icons, label: 'Brand logos' }
};

const RANK = Object.keys(PLACEMENTS);
const UNKNOWN: Placement = { section: AddSection.Plugins };

const placementOf = (plugin: string) => PLACEMENTS[plugin] ?? UNKNOWN;
const rankOf = (plugin: string) => (RANK.includes(plugin) ? RANK.indexOf(plugin) : RANK.length);

const relabelled = (one: Contributed): Contributed => {
  const label = placementOf(one.plugin).label;
  return label ? { ...one, entry: { ...one.entry, title: label } } : one;
};

function sectionItems(section: AddSection, contributed: Contributed[]): MenuItem[] {
  const mine = contributed
    .filter((one) => placementOf(one.plugin).section === section)
    .sort((a, b) => rankOf(a.plugin) - rankOf(b.plugin))
    .map(relabelled);
  if (mine.length === 0) {
    return [];
  }
  return [{ id: `section:${section}`, label: section, heading: true }, ...addMenuItems([], mine)];
}

export const moreMenu = (base: MenuItem[], contributed: Contributed[]): MenuItem[] => [...base, ...Object.values(AddSection).flatMap((section) => sectionItems(section, contributed))];

export const LIBRARY_ID = 'library';

const NEEDS_SELECTION = 'Select an element first';

type InsertMenu = { canAdd: boolean; base: MenuItem[]; contributed: Contributed[] };

export const insertMenu = ({ canAdd, base, contributed }: InsertMenu): MenuItem[] => [
  ...ADD_ITEMS.map((item) => (canAdd ? item : { ...item, disabled: NEEDS_SELECTION })),
  { id: LIBRARY_ID, label: 'Library' },
  ...moreMenu(base, contributed)
];
