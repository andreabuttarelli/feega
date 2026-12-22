import { shownColour } from '@feega/live-edit/token-colour';

const BLACK = '#000000';
const NO_ALPHA = '00';

export const hexOf = (css: string): string => shownColour(css)?.slice(0, BLACK.length) ?? BLACK;

const TYPED_COLOUR = /^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|var)\([^()]*(\([^()]*\)[^()]*)*\)|[a-z]+)$/i;

export const validColour = (raw: string): string | null => {
  const text = raw.trim();
  return TYPED_COLOUR.test(text) ? text : null;
};

export function commitTyped(input: { value: string; toggleAttribute: (name: string, on: boolean) => unknown }, apply: (css: string) => void) {
  const css = validColour(input.value);
  input.toggleAttribute('aria-invalid', css === null);
  if (css !== null) {
    apply(css);
  }
}

export const paintOf = (css: string): string | null => (shownColour(css)?.slice(BLACK.length) === NO_ALPHA ? null : hexOf(css));
