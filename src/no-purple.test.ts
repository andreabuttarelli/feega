import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const ROOTS = ['src', 'inspect/src', 'landing/src', 'desktop', 'packages/desktop-ui'];
const EXTENSIONS = new Set(['.css', '.svelte']);
const SKIPPED_DIRS = new Set(['node_modules', 'dist', 'build', '.svelte-kit', 'out']);
const ALLOWED_OFFENCES = new Set<string>([
  'inspect/src/webview/ColorPicker.svelte: #f0f',
  'inspect/src/webview/DesignLogos.svelte: #a259ff',
  'src/app.css: #8134af',
  'landing/src/lib/site/tools/mock/GradientMock.svelte: #8b5cf6',
]);
const HEX = /#([0-9a-f]{6}|[0-9a-f]{3})\b/gi;
const NAMED = /\b(?:violet|purple|blueviolet|indigo|orchid|plum|lavender)\b/gi;
const PURPLE_HUE_MIN = 250;
const PURPLE_HUE_MAX = 320;
const MIN_SATURATION = 0.2;
const MIN_LIGHTNESS = 0.15;

function expand(hex: string): string {
  return hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
}

function hueOf(r: number, g: number, b: number, max: number, delta: number): number {
  if (max === r) {
    return 60 * (((g - b) / delta + 6) % 6);
  }

  if (max === g) {
    return 60 * ((b - r) / delta + 2);
  }

  return 60 * ((r - g) / delta + 4);
}

function isPurple(hex: string): boolean {
  const full = expand(hex);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (delta === 0) {
    return false;
  }

  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  const hue = hueOf(r, g, b, max, delta);

  return hue >= PURPLE_HUE_MIN && hue <= PURPLE_HUE_MAX && saturation >= MIN_SATURATION && lightness >= MIN_LIGHTNESS;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIPPED_DIRS.has(entry.name)) {
      continue;
    }

    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(path));
      continue;
    }

    if (EXTENSIONS.has(extname(entry.name))) {
      out.push(path);
    }
  }

  return out;
}

function offences(file: string): string[] {
  const text = readFileSync(file, 'utf8');
  const hexes = [...text.matchAll(HEX)].map((m) => m[0]).filter((h) => isPurple(h.slice(1)));
  const names = [...text.matchAll(NAMED)].map((m) => m[0]);

  return [...hexes, ...names].map((value) => `${relative(REPO, file)}: ${value}`);
}

describe('viola non è un colore Feega', () => {
  it('nessun viola in CSS e Svelte di app, inspect, landing e desktop', () => {
    const found = ROOTS.flatMap((root) => listFiles(join(REPO, root)))
      .flatMap(offences)
      .filter((offence) => !ALLOWED_OFFENCES.has(offence));

    expect(found).toEqual([]);
  });
});
