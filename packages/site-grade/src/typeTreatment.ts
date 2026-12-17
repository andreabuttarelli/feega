import { px, selectorOf, type Node } from './scan';

const DISPLAY_PX = 24;
const MAX_LEADING = 1.15;
const MIN_LEADING = 0.7;
const SAMPLE_LIMIT = 6;
const COMMON_UI = /^(inter|inter var|inter tight|roboto|open sans|arial|helvetica|helvetica neue|system-ui|-apple-system|blinkmacsystemfont|segoe ui|ui-sans-serif|poppins|montserrat|lato|geist|geist sans|sans-serif|nunito|nunito sans|source sans.*|noto sans|dm sans|plus jakarta sans|manrope|work sans|raleway|ubuntu|oxygen|cantarell|fira sans)$/;

export type Treated = { readonly selector: string; readonly fs: number; readonly lineHeight: number; readonly tracking: number; readonly passes: boolean; readonly family: string };

const trackingEm = (n: Node): number => (n.cs.letterSpacing === 'normal' ? 0 : px(n.cs.letterSpacing) / n.fs);
const leading = (n: Node): number => (n.cs.lineHeight === 'normal' ? 1.2 : px(n.cs.lineHeight) / n.fs);

export const familyName = (n: Node): string => n.cs.fontFamily.split(',')[0].trim().replace(/^['"]|['"]$/g, '').toLowerCase();
export const isCommonFace = (n: Node): boolean => COMMON_UI.test(familyName(n));

export const requiredTracking = (fs: number): number => -Math.min(0.06, Math.max(0.01, 0.01 + ((fs - DISPLAY_PX) / 56) * 0.04));

export function displayText(nodes: readonly Node[]): Treated[] {
  return nodes
    .filter((n) => n.textChars >= 3 && n.fs >= DISPLAY_PX)
    .map((n) => {
      const lineHeight = leading(n);
      const tracking = trackingEm(n);
      return { selector: selectorOf(n.el), fs: n.fs, lineHeight, tracking, passes: lineHeight >= MIN_LEADING && lineHeight <= MAX_LEADING && tracking <= -0.01, family: familyName(n) };
    });
}

export function treatedShare(nodes: readonly Node[]): { share: number; samples: Treated[] } {
  const items = displayText(nodes);
  const share = items.length ? items.filter((i) => i.passes).length / items.length : 0;

  return { share, samples: items.slice(0, SAMPLE_LIMIT) };
}

export function distinctiveShare(nodes: readonly Node[], webSafe: RegExp): number {
  const text = nodes.filter((n) => n.textChars > 0 && n.fs > 0);
  const total = text.reduce((s, n) => s + n.textChars, 0);
  const own = text.filter((n) => !webSafe.test(familyName(n)) && !isCommonFace(n)).reduce((s, n) => s + n.textChars, 0);

  return total ? own / total : 0;
}
