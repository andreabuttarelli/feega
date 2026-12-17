import { familyName } from './typeTreatment';
import type { Node } from './scan';

const MIN_SIGNALS = 4;
const FLEX_GRID_SHARE = 0.08;
const DOMINANT_FAMILY = 0.85;
const EFFECT_NODES = 3;
const MAX_GIFS = 2;
const MAX_DEFAULT_SHARE = 0.05;

export type NeglectInputs = {
  readonly distinctFontShare: number;
  readonly legacyTags: number;
  readonly nestedTables: number;
  readonly tiledBackground: number;
  readonly gifs: number;
  readonly defaultSerifShare: number;
  readonly defaultLinkShare: number;
};

export type Deliberate = { readonly deliberate: boolean; readonly signals: readonly string[] };

const usesCustomProperties = (doc: Document): boolean => {
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      if (Array.from(sheet.cssRules).slice(0, 400).some((r) => r.cssText.includes('var(--'))) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
};

export function deliberateDesign(nodes: readonly Node[], doc: Document, n: NeglectInputs): Deliberate {
  const clean = n.legacyTags === 0 && n.nestedTables === 0 && !n.tiledBackground && n.gifs <= MAX_GIFS && n.defaultSerifShare <= MAX_DEFAULT_SHARE && n.defaultLinkShare <= MAX_DEFAULT_SHARE;
  const text = nodes.filter((x) => x.textChars > 0 && x.fs > 0);
  const total = text.reduce((s, x) => s + x.textChars, 0) || 1;
  const byFamily = new Map<string, number>();
  text.forEach((x) => byFamily.set(familyName(x), (byFamily.get(familyName(x)) ?? 0) + x.textChars));
  const top = Math.max(0, ...byFamily.values());

  const signals: string[] = [];
  if (n.distinctFontShare >= 0.5) {
    signals.push('distinctive typeface');
  }
  if (nodes.filter((x) => /flex|grid/.test(x.cs.display)).length / Math.max(1, nodes.length) >= FLEX_GRID_SHARE) {
    signals.push('flex or grid layout');
  }
  if (usesCustomProperties(doc)) {
    signals.push('custom properties');
  }
  if (nodes.filter((x) => x.cs.transform !== 'none' || x.cs.mixBlendMode !== 'normal').length >= EFFECT_NODES) {
    signals.push('transforms or blend modes');
  }
  if (top / total >= DOMINANT_FAMILY) {
    signals.push('one typeface used throughout');
  }

  const ok = clean && n.distinctFontShare >= 0.5 && signals.length >= MIN_SIGNALS;
  return { deliberate: ok, signals: ok ? signals : [] };
}
