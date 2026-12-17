import type { Metrics } from './metrics';
import type { Check, Finding } from './types';

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
const pct = (n: number) => `${Math.round(n * 100)}%`;

type Item = { readonly title: string; readonly max: number; readonly got: number; readonly detail: string; readonly why: string };

const finish = (items: readonly Item[], missing: 'craft' | 'clutter'): Check => {
  const lost = items.filter((i) => i.got < i.max);
  const penalty = items.reduce((s, i) => s + (i.max - i.got), 0);
  const findings: Finding[] = [...lost].sort((a, b) => b.max - b.got - (a.max - a.got)).slice(0, 3).map((i) => ({ title: i.title, selector: missing === 'craft' ? 'page' : 'document', value: i.detail, why: i.why, penalty: i.max - i.got }));
  const note = lost.length ? [...lost].sort((a, b) => b.max - b.got - (a.max - a.got)).slice(0, 2).map((i) => `${i.title.toLowerCase()} (${i.detail})`).join('; ') : items.slice(0, 2).map((i) => i.detail).join('; ');
  return { penalty, note, findings };
};

const treatmentDetail = (m: Metrics): string => {
  const set = m.displaySamples.slice(0, 3).map((d) => `${d.selector} ${Math.round(d.fs)}px lh ${Math.round(d.lineHeight * 100) / 100} ls ${Math.round(d.tracking * 1000) / 1000}em`).join('; ');
  return `${pct(m.distinctFontShare)} of text in a distinctive face, ${pct(m.treatedHeadingShare)} of display text tight and tracked${set ? ` (${set})` : ''}`;
};

export function craft(m: Metrics): Check {
  const ratio = m.scaleRatio;
  const scale = m.deliberate ? 20 : ratio >= 3 ? 20 : ratio >= 2.5 ? 14 : ratio >= 2 ? 8 : ratio >= 1.5 ? 3 : 0;
  const container = m.deliberate || m.containerWidth > 0 ? 25 : m.gutterShare >= 0.85 ? 5 : 0;
  const plain = Math.max(m.defaultSerifShare, m.defaultLinkShare);
  const radius = m.deliberate || m.radiusDominance >= 0.35 ? 5 : 0;

  return finish(
    [
      { title: 'Typography treatment', max: 15, got: Math.round(15 * clamp(Math.max(m.distinctFontShare / 0.5, m.treatedHeadingShare / 0.6), 1)), detail: treatmentDetail(m), why: 'A common face is fine when display text is set deliberately: line-height 0.7–1.15 and negative tracking on text of 24px or more. Defaults on large text read as untreated.' },
      { title: 'Centred max-width container', max: 25, got: container, detail: m.containerWidth ? `${Math.round(m.containerWidth)}px centred` : 'no centred max-width wrapper', why: 'A fixed content column with gutters is the base of every grid.' },
      { title: 'Type hierarchy', max: 20, got: scale, detail: `largest text is ${ratio.toFixed(1)}× body (${Math.round(m.bodyPx)}px)`, why: 'A clear hierarchy needs the headline well above body size.' },
      { title: 'Not browser-default styling', max: 15, got: Math.round(15 * (1 - plain)), detail: `${pct(m.defaultSerifShare)} default serif text, ${pct(m.defaultLinkShare)} default-blue links`, why: 'Times New Roman and #0000EE links mean no one styled the page.' },
      { title: 'Whitespace', max: 10, got: (m.contentCover <= 0.8 || m.imageCover >= 0.4) && m.itemsPerFold >= 6 ? 10 : 0, detail: `${pct(1 - m.contentCover)} of the first 3 screens is empty`, why: 'Breathing room separates sections.' },
      { title: 'Consistent corner radius', max: 5, got: radius, detail: `${pct(m.radiusDominance)} of rounded boxes share one radius`, why: 'One dominant radius signals a system.' },
      { title: 'Few alignment lines', max: 5, got: m.deliberate || m.alignLines <= 8 ? 5 : 0, detail: `${m.alignLines} shared left edges`, why: 'Text should hang off a few shared lines.' }
    ],
    'craft'
  );
}

export function clutter(m: Metrics, elements: number): Check {
  const legacy = clamp(m.legacyTags >= 100 ? 40 : m.legacyTags * 1.5, 40);
  const items = clamp((m.itemsPerFold - 80) / 6, 40);
  const loud = clamp(m.loudShare * 100, 12);
  const hues = clamp((m.hueBuckets - 3) * 6, 12);
  const sparse = elements < 60 ? 20 : 0;
  const tiny = m.bodyPx < 14 && m.tinyTextShare > 0.9 ? 10 : 0;
  const noContainer = m.containerWidth === 0 && !m.deliberate ? 10 : 0;
  const hardCoded = clamp(m.gifs * 2, 20) + (m.tiledBackground ? 12 : 0) + clamp(m.nestedTables * 5, 10);
  const defaults = clamp(Math.max(m.defaultSerifShare, m.defaultLinkShare) * 25, 25) + (m.customFontShare < 0.1 && !m.deliberate ? 10 : 0);
  const over = m.textOverImage > 0.6 ? 6 : 0;

  const lines: { title: string; lost: number; max: number; detail: string; why: string }[] = [
    { title: 'Legacy markup', lost: legacy, max: 40, detail: `${m.legacyTags} font/center/marquee/bgcolor elements`, why: 'Presentational HTML from the 1990s.' },
    { title: 'Visual density', lost: items, max: 40, detail: `${m.itemsPerFold} text runs and images in the first screen`, why: 'Hundreds of competing items leave no focal point.' },
    { title: 'Animated GIFs and tiled backgrounds', lost: hardCoded, max: 42, detail: `${m.gifs} GIFs, ${m.tiledBackground ? 'tiled' : 'no tiled'} background, ${m.nestedTables} layout tables`, why: 'Decoration that fights the content.' },
    { title: 'Browser defaults', lost: defaults, max: 35, detail: `${pct(m.defaultSerifShare)} default serif, ${pct(m.defaultLinkShare)} default links, ${pct(m.customFontShare)} custom font`, why: 'No evidence of a designed type or link style.' },
    { title: 'Nearly empty page', lost: sparse, max: 20, detail: `${elements} visible elements`, why: 'Too little rendered content to show any design.' },
    { title: 'No content container', lost: noContainer, max: 10, detail: 'text is not held in a centred max-width column', why: 'Content runs edge to edge or sits off-grid.' },
    { title: 'Loud colour', lost: loud, max: 12, detail: `${pct(m.loudShare)} of the first screens in fully saturated fills`, why: 'Saturated blocks clash and tire the eye.' },
    { title: 'Clashing hues', lost: hues, max: 12, detail: `${m.hueBuckets} distinct hues in use`, why: 'A page needs one accent, not a rainbow.' },
    { title: 'Tiny body text', lost: tiny, max: 10, detail: `body ${Math.round(m.bodyPx)}px, ${pct(m.tinyTextShare)} under 14px`, why: 'Small text hurts reading.' },
    { title: 'Text over busy images', lost: over, max: 6, detail: `${pct(m.textOverImage)} of text sits on a background image`, why: 'Image backgrounds lower legibility.' }
  ];

  const items2: Item[] = lines.map((l) => ({ title: l.title, max: l.max, got: l.max - l.lost, detail: l.detail, why: l.why }));
  const check = finish(items2, 'clutter');

  return { ...check, penalty: Math.min(100, check.penalty) };
}

export const GATE_FLOOR = 45;
export const GATE_SPAN = 45;

export function gate(craftScore: number, clutterScore: number): { factor: number; reason: string } {
  const quality = (craftScore + clutterScore) / 2;
  const factor = clamp((quality - GATE_FLOOR) / GATE_SPAN, 1);

  return { factor, reason: `design quality ${Math.round(quality)} (craft ${craftScore}, clutter ${clutterScore}); below ${GATE_FLOOR + GATE_SPAN} the overall is scaled down, at ${GATE_FLOOR} or less it is 0` };
}
