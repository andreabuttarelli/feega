import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['src', 'inspect/src', 'desktop/src', 'site-extension/src', 'packages', 'landing/src', 'landing/static/site', 'web-docs/src', 'web-blog/src', 'mobile/app', 'mobile/src'];
const SOURCE = /\.(svelte|css|astro|html|tsx)$/;
const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'build', '.svelte-kit']);
const MIN_BAR_WIDTH_PX = 2;
const NOT_A_BAR = /none|transparent|dashed|dotted|^0\b/;
const ACCENT_OR_STATUS = /accent|orange|blue|red|green|amber|yellow|purple|danger|warning|success|status/i;
const HEX = /#([0-9a-f]{6})\b/gi;
const MAX_GREY_SPREAD = 24;

const GLYPHS_DRAWN_WITH_BORDERS = [
  'landing/src/lib/site/pricing/PriceGrid.svelte',
  'src/lib/components/settings/pages/BillingPage.svelte',
  'inspect/src/webview/SectionLabels.svelte'
];

const SIDE_BORDER = /border-(?:left|right|inline-start|inline-end|inline)(-color)?:\s*([^;}]+)/g;
const INSET_BAR = /inset\s+-?(\d+)px\s+0\s+0\s+(?:0\s+)?[^;,}]+/g;
const NATIVE_BAR = /border(?:Left|Right)Width:\s*(\d+)/g;
const NATIVE_COLOURED = /border(?:Left|Right)Color:\s*color\.(?!divider)\w+/g;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (SKIPPED_DIRS.has(entry.name)) {
      return [];
    }

    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sources(full);
    }

    return SOURCE.test(entry.name) ? [full] : [];
  });
}

function tinted(value: string): boolean {
  return [...value.matchAll(HEX)].some(([, hex]) => {
    const channels = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16));

    return Math.max(...channels) - Math.min(...channels) > MAX_GREY_SPREAD;
  });
}

function offenders(file: string, text: string): string[] {
  const found: string[] = [];

  for (const match of text.matchAll(SIDE_BORDER)) {
    const value = match[2].trim();
    const width = Number(/(\d*\.?\d+)px/.exec(value)?.[1] ?? 1);
    const coloured = ACCENT_OR_STATUS.test(value) || tinted(value);
    const colourOnly = Boolean(match[1]);
    const bar = !NOT_A_BAR.test(value) && (coloured || (!colourOnly && width >= MIN_BAR_WIDTH_PX));
    if (bar) {
      found.push(`${file}: ${match[0].trim()}`);
    }
  }

  for (const match of text.matchAll(INSET_BAR)) {
    if (Number(match[1]) >= MIN_BAR_WIDTH_PX) {
      found.push(`${file}: ${match[0].trim()}`);
    }
  }

  for (const match of text.matchAll(NATIVE_BAR)) {
    if (Number(match[1]) >= MIN_BAR_WIDTH_PX) {
      found.push(`${file}: ${match[0]}`);
    }
  }

  for (const match of text.matchAll(NATIVE_COLOURED)) {
    found.push(`${file}: ${match[0]}`);
  }

  return found;
}

describe('one-sided accent borders', () => {
  it('no component or stylesheet draws a coloured bar on one side', () => {
    const found = ROOTS.flatMap(sources)
      .filter((file) => !GLYPHS_DRAWN_WITH_BORDERS.includes(file))
      .flatMap((file) => offenders(file, readFileSync(file, 'utf8')));

    expect(found).toEqual([]);
  });

  it('catches a left bar, an inset bar and a native one', () => {
    expect(offenders('a.css', 'border-left: 3px solid var(--ui-accent);')).toHaveLength(1);
    expect(offenders('a.css', 'border-left-color: #2f6bff;')).toHaveLength(1);
    expect(offenders('a.css', 'box-shadow: inset 2px 0 0 var(--ui-accent);')).toHaveLength(1);
    expect(offenders('a.tsx', 'borderLeftWidth: 3, borderLeftColor: color.divider')).toHaveLength(1);
  });

  it('lets a neutral hairline and a dashed marker through', () => {
    expect(offenders('a.css', 'border-left: 1px solid var(--ui-divider);')).toEqual([]);
    expect(offenders('a.css', 'border-left: 1px dashed rgba(255, 81, 0, 0.75);')).toEqual([]);
    expect(offenders('a.css', 'box-shadow: inset 0 2px 0 var(--ui-accent);')).toEqual([]);
  });
});
