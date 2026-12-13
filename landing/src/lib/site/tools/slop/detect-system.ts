import type { Page } from './page';

const COLOR_LIMIT = 16;
const SIZE_LIMIT = 12;
const RADII_LIMIT = 6;
const HEX_LIMIT = 12;

const LISTED_MAX = 8;

const listed = (values: readonly string[], count: number, unit: string) => [`${count} ${unit}: ${values.slice(0, LISTED_MAX).join(', ')}${values.length > LISTED_MAX ? ', …' : ''}`];

export const tooManyColors = (page: Page): string[] => (page.css.colors.length > COLOR_LIMIT ? [`${page.css.colors.length} distinct colours`] : []);

export const tooManySizes = (page: Page): string[] =>
  page.css.fontSizes.length > SIZE_LIMIT ? listed([...page.css.fontSizes].sort((a, b) => parseFloat(a) - parseFloat(b)), page.css.fontSizes.length, 'font sizes') : [];

export const tooManyRadii = (page: Page): string[] => (page.css.radii.length > RADII_LIMIT ? listed(page.css.radii, page.css.radii.length, 'corner radii') : []);

const GENERIC = new Set(['sans-serif', 'serif', 'monospace', 'cursive', 'fantasy', 'ui-sans-serif', 'ui-serif', 'ui-monospace']);
const OVERUSED = new Set(['inter', 'roboto', 'arial', 'helvetica', 'helvetica neue', 'system-ui', '-apple-system', 'blinkmacsystemfont', 'segoe ui', 'poppins', 'montserrat', 'open sans', 'lato', 'space grotesk', 'dm sans', 'plus jakarta sans', 'outfit', 'manrope']);

export function overusedFont(page: Page): string[] {
  const named = page.css.families.filter((f) => !GENERIC.has(f));

  return named.length > 0 && named.every((f) => OVERUSED.has(f)) ? [`only ${named.join(', ')}`] : [];
}

export const hardcodedColors = (page: Page): string[] =>
  page.css.hexLiterals >= HEX_LIMIT && page.css.varReads === 0 ? [`${page.css.hexLiterals} hex colours written inline, no design tokens`] : [];
