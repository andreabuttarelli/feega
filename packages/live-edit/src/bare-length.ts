import type { Css } from './style-attr';

const LENGTH_PROPERTY = /^(?:font-size|letter-spacing|gap|row-gap|column-gap|top|right|bottom|left|(?:min-|max-)?(?:width|height)|(?:padding|margin)(?:-(?:top|right|bottom|left))?|border(?:-(?:top|right|bottom|left))?-width|border(?:-(?:top|bottom)-(?:left|right))?-radius)$/;
const BARE_NUMBER = /^-?\d*\.?\d+$/;

export function bareLength(css: Css | undefined): string | null {
  const found = Object.entries(css ?? {}).find(([name, value]) => LENGTH_PROPERTY.test(name) && BARE_NUMBER.test(value.trim()) && Number(value) !== 0);

  return found ? found[0] : null;
}
