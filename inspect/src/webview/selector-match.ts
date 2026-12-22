import { sourceText } from './page-bridge';
import type { Pick } from '../messages';

export type Candidate = { source: string; text: string; colour: string };

export const MANY = 8;

const HEX = /#([0-9a-f]{6})\b/gi;
const RGB = /rgba?\((\d+),\s*(\d+),\s*(\d+)/;
const KEY_SEPARATOR = '\u0000';

export const resolveKey = (selector: string, snippet = ''): string => `${selector}${KEY_SEPARATOR}${snippet}`;

const hexOf = (rgb: string): string | null => {
  const found = rgb.match(RGB);

  return found ? found.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, '0')).join('') : null;
};

type Reads = { find: (selector: string, index: number) => Promise<Pick | null>; rest: () => Promise<void> };

export const selectorReads = ({ find, rest }: Reads) => async (selector: string): Promise<Candidate[]> => {
  const found: Candidate[] = [];
  for (let index = 0; index <= MANY; index++) {
    await rest();
    const hit = await find(selector, index);
    if (!hit) {
      break;
    }
    found.push({ source: sourceText(hit.source), text: hit.inner ?? hit.rendered ?? '', colour: hit.styles.color ?? '' });
  }

  return found;
};

const unique = (candidates: Candidate[]): string[] => [...new Set(candidates.map((one) => one.source))];

export function everyMatch(candidates: Candidate[]): string[] {
  const sources = unique(candidates);

  return sources.length > MANY ? [] : sources;
}

export function narrowTo(candidates: Candidate[], snippet: string): string[] {
  const sources = unique(candidates);
  if (sources.length <= 1) {
    return sources;
  }
  const words = snippet.trim();
  const colours = [...snippet.matchAll(HEX)].map((found) => found[1].toLowerCase());
  const fits = candidates.filter((one) => (words !== '' && one.text.includes(words)) || colours.includes(hexOf(one.colour) ?? ''));
  const left = unique(fits);

  return left.length === 1 ? left : [];
}
