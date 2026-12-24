import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { Kind, scanDesign, type Item } from '@feega/live-edit/design-system';
import type { Breakpoints } from '@feega/live-edit/breakpoints';
import { Styling } from '../../messages';
import { breakpointsOf } from '../breakpoints';
import { DESIGN_FILE } from '../design-rule';
import { readRolesCache, rolesCacheFile } from '../design-roles-file';
import { scanProject } from '../project-scan';
import { scalesOf } from '../scales';
import { StylingChoice } from '../../settings';
import { stylingOf } from '../styling';
import { themesOf } from '../themes';

export type Used = { token?: string; value: string; modes?: Record<string, string>; uses: number };

export type DesignBrief = {
  styling: Styling;
  colours: Used[];
  fonts: Used[];
  textStyles: Used[];
  typeScale: string[];
  spacing: Used[];
  radii: Used[];
  shadows: Used[];
  breakpoints: Breakpoints;
  themes: string[];
  rules: string | null;
  roles: string | null;
};

const SCAN_FILES = 400;
const LISTED = 16;
const RULES_CAP = 6000;

const modesOf = (item: Item): Record<string, string> => Object.fromEntries(Object.entries(item.token?.modes ?? {}).map(([mode, { raw }]) => [mode, raw]));

const usedOf = (item: Item): Used => ({ ...(item.token ? { token: item.token.name, modes: modesOf(item) } : {}), value: item.value, uses: item.uses.length });

const ofKind = (items: Item[], kind: Kind): Used[] => items.filter((item) => item.kind === kind).slice(0, LISTED).map(usedOf);

export async function sourcesOf(root: string): Promise<{ path: string; text: string }[]> {
  const scan = await scanProject(root, SCAN_FILES);
  const files = await Promise.all([...scan.sheets, ...scan.sources].map(async (file) => ({ path: relative(root, file), text: await readFile(file, 'utf8').catch(() => null) })));

  return files.filter((f): f is { path: string; text: string } => f.text !== null);
}

export async function designBrief(root: string, rolesFile: string = rolesCacheFile(root)): Promise<DesignBrief> {
  const [items, breakpoints, themes, styling, rules] = await Promise.all([
    sourcesOf(root).then(scanDesign),
    breakpointsOf(root),
    themesOf(root),
    stylingOf(root),
    readFile(join(root, DESIGN_FILE), 'utf8').catch(() => null)
  ]);
  const scales = await scalesOf(root, StylingChoice.Auto);

  return {
    styling,
    colours: ofKind(items, Kind.Colour),
    fonts: ofKind(items, Kind.Font),
    textStyles: ofKind(items, Kind.TextStyle),
    typeScale: scales ? scales.fontSize.map((step) => `${step.name} ${step.px}px`) : ofKind(items, Kind.Size).map((size) => size.value),
    spacing: ofKind(items, Kind.Spacing),
    radii: ofKind(items, Kind.Radius),
    shadows: ofKind(items, Kind.Shadow),
    breakpoints,
    themes: themes.map((theme) => theme.name),
    rules: rules === null ? null : rules.slice(0, RULES_CAP),
    roles: await readRolesCache(rolesFile)
  };
}
