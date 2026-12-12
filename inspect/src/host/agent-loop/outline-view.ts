export type RawElement = {
  role: string;
  level?: number;
  text: string;
  box: { x: number; y: number; w: number; h: number };
  color: string;
  background: string;
  font: { family: string; size: number | null; weight: string; line: number | null };
  src: string | null;
};

export type PageFacts = { title: string; width: number; height: number; viewportHeight: number };

export type RawOutline = { page: PageFacts; elements: RawElement[]; omitted: number };

export type OutlineView = { page: PageFacts; elements: string[]; omitted: number };

const CHANNELS = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/;
const HEX_RADIX = 16;
const HEX_DIGITS = 2;
const WCAG_TEXT = 4.5;
const WCAG_LARGE = 3;
const LARGE_PX = 24;
const LARGE_BOLD_PX = 18.66;
const BOLD_WEIGHT = 700;
const LUMA_LINEAR_CUTOFF = 0.03928;
const LUMA_WEIGHTS = [0.2126, 0.7152, 0.0722];
const TEXT_ROLES = new Set(['heading', 'text', 'link', 'button', 'item']);

function channelsOf(color: string): number[] {
  const found = CHANNELS.exec(color);

  return found ? [Number(found[1]), Number(found[2]), Number(found[3])] : [0, 0, 0];
}

export const hexOf = (color: string): string => `#${channelsOf(color).map((c) => c.toString(HEX_RADIX).padStart(HEX_DIGITS, '0')).join('')}`;

const lumaOf = (color: string): number =>
  channelsOf(color)
    .map((c) => c / 255)
    .map((c) => (c <= LUMA_LINEAR_CUTOFF ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * LUMA_WEIGHTS[i], 0);

export function contrastOf(foreground: string, background: string): number {
  const [light, dark] = [lumaOf(foreground), lumaOf(background)].sort((a, b) => b - a);

  return (light + 0.05) / (dark + 0.05);
}

const roleName = (element: RawElement): string => (element.level ? `h${element.level}` : element.role);

const isLarge = (element: RawElement): boolean => (element.font.size ?? 0) >= LARGE_PX || ((element.font.size ?? 0) >= LARGE_BOLD_PX && Number(element.font.weight) >= BOLD_WEIGHT);

function contrastNote(element: RawElement): string | null {
  if (!TEXT_ROLES.has(element.role) || element.text === '') {
    return null;
  }
  const ratio = contrastOf(element.color, element.background);

  return ratio < (isLarge(element) ? WCAG_LARGE : WCAG_TEXT) ? `contrast ${ratio.toFixed(1)} low` : null;
}

const fontText = ({ family, size, line }: RawElement['font']): string => [family, size === null ? null : line === null ? `${size}` : `${size}/${line}`].filter(Boolean).join(' ');

export const sourceOf = (src: string | null): string | null => (src ? src.split(':').slice(0, 2).join(':') : null);

function lineOf(element: RawElement): string {
  const { box, font } = element;
  const parts = [
    roleName(element),
    element.text === '' ? null : `"${element.text}"`,
    `${box.w}x${box.h}`,
    `@${box.x},${box.y}`,
    hexOf(element.color),
    `on ${hexOf(element.background)}`,
    fontText(font),
    font.weight === '400' || font.size === null ? null : font.weight,
    contrastNote(element),
    sourceOf(element.src)
  ];

  return parts.filter((part) => part !== null && part !== '').join(' ');
}

export const outlineView = ({ page, elements, omitted }: RawOutline): OutlineView => ({ page, elements: elements.map(lineOf), omitted });
