import { CHECKED, CHECKED_LABEL, VARIANTS } from './variants';
import type { Variant } from './variant';

export { CHECKED, CHECKED_LABEL };

export const ALT_LANDINGS: readonly Variant[] = VARIANTS;

export const landingFor = (slug: string): Variant | undefined => ALT_LANDINGS.find((v) => v.slug === slug);

const WORD_BREAK = /\s+/;

export function wordsOf(v: Variant): number {
  const parts = [
    v.h1,
    v.subhead,
    v.keepTool,
    ...v.differentiators.flatMap((d) => [d.heading, d.text]),
    ...v.strip.flatMap((r) => [r.aspect, r.tool, r.feega]),
    ...v.faq.flatMap((f) => [f.q, f.a])
  ];

  return parts.join(' ').split(WORD_BREAK).filter(Boolean).length;
}
