import { buttons, emphasis, labelOf } from './measure';
import { backdrop, chroma, contrast, hex, luminance, over, parseColor, px, selectorOf, type Node } from './scan';
import { displayText, requiredTracking } from './typeTreatment';
import type { Category, CategoryId, Check, Finding } from './types';

export type Ctx = {
  readonly nodes: readonly Node[];
  readonly doc: Document;
  readonly viewport: number;
  readonly viewportH: number;
  readonly byEl: ReadonlyMap<Element, Node>;
};

export type Outcome = { readonly frac: number; readonly value: string; readonly selector: string } | null;

export type RuleDef = {
  readonly id: string;
  readonly category: CategoryId;
  readonly title: string;
  readonly max: number;
  readonly why: string;
  readonly fix: string;
  readonly sources: string;
  readonly run: (c: Ctx) => Outcome;
};

export const HEADING = /^h[1-6]$/;
const SUBTITLE_MIN_CHARS = 10;
const EYEBROW_MAX_CHARS = 40;
const DISPLAY_BIG = 32;
const OK: Outcome = null;
const MAX_FINDINGS = 8;
const CATEGORY_CAP = 30;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
export const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const em = (n: number) => `${r3(n)}em`;
export const sel = (n: Node) => selectorOf(n.el);
export const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
const weightOf = (n: Node) => parseInt(n.cs.fontWeight, 10) || 400;
const lhOf = (n: Node) => (n.cs.lineHeight === 'normal' ? 1.2 : px(n.cs.lineHeight) / n.fs);
const trackOf = (n: Node) => (n.cs.letterSpacing === 'normal' ? 0 : px(n.cs.letterSpacing) / n.fs);

export const text = (c: Ctx) => c.nodes.filter((n) => n.textChars > 0 && n.fs > 0 && n.rect.width > 2 && n.rect.height > 2);
const heads = (c: Ctx) => c.nodes.filter((n) => HEADING.test(n.tag) && n.textChars > 0 && n.rect.width > 2 && n.rect.height > 2);
const body = (c: Ctx) => c.nodes.filter((n) => n.textChars >= 40 && n.fs <= 24 && !HEADING.test(n.tag));
export const inChrome = (n: Node) => !!n.el.closest('header, nav, footer, aside, [role="navigation"], [role="banner"], [role="dialog"]');
export const pass = (frac: number, value: string, selector: string): Outcome => (frac > 0 ? { frac: clamp01(frac), value, selector } : OK);

export function titleAndSubtitle(c: Ctx): { title: Node; sub: Node } | null {
  const title = c.nodes.find((n) => n.tag === 'h1' && n.textChars > 0 && n.rect.width > 8 && n.rect.height > 8 && n.rect.top < c.viewportH * 1.5);
  if (!title) {
    return null;
  }

  let el = title.el.nextElementSibling;
  while (el) {
    const n = c.byEl.get(el);
    if (n && (el.textContent ?? '').trim().length >= SUBTITLE_MIN_CHARS) {
      return n.fs < title.fs ? { title, sub: n } : null;
    }
    el = el.nextElementSibling;
  }

  const wrapped = title.el.parentElement?.nextElementSibling;
  const n = wrapped ? c.byEl.get(wrapped) : undefined;
  return n && n.fs < title.fs && (wrapped?.textContent ?? '').trim().length >= SUBTITLE_MIN_CHARS ? { title, sub: n } : null;
}

function eyebrowOf(c: Ctx, h: Node): Node | null {
  const prev = h.el.previousElementSibling;
  const n = prev ? c.byEl.get(prev) : undefined;
  if (!n || n.fs >= h.fs * 0.6 || (prev?.textContent ?? '').trim().length > EYEBROW_MAX_CHARS || (prev?.textContent ?? '').trim().length < 2) {
    return null;
  }
  return n;
}

const isCaps = (n: Node) => n.cs.textTransform === 'uppercase';

const tones = (c: Ctx, pred: (n: Node) => boolean) => text(c).filter(pred);

function neutralTiers(c: Ctx): Set<number> {
  const tiers = new Set<number>();
  const add = (v: string) => {
    const col = parseColor(v);
    if (col.a >= 0.5 && chroma(col) <= 14) {
      tiers.add(Math.round(luminance(col) * 10));
    }
  };
  for (const n of c.nodes) {
    if (n.textChars > 0) {
      add(n.cs.color);
    }
    add(n.cs.backgroundColor);
    if (px(n.cs.borderTopWidth) > 0) {
      add(n.cs.borderTopColor);
    }
  }
  return tiers;
}

function hueShares(c: Ctx): { bucket: number; share: number; sample: Node }[] {
  const w = new Map<number, { weight: number; sample: Node }>();
  const add = (v: string, n: Node, weight: number) => {
    const col = parseColor(v);
    if (col.a < 0.5 || chroma(col) < 50) {
      return;
    }
    const mx = Math.max(col.r, col.g, col.b);
    const mn = Math.min(col.r, col.g, col.b);
    const d = mx - mn;
    const h = mx === col.r ? ((col.g - col.b) / d) % 6 : mx === col.g ? (col.b - col.r) / d + 2 : (col.r - col.g) / d + 4;
    const bucket = Math.floor((((h * 60 + 360) % 360) + 15) / 30) % 12;
    const hit = w.get(bucket);
    w.set(bucket, { weight: (hit?.weight ?? 0) + weight, sample: hit?.sample ?? n });
  };
  for (const n of c.nodes) {
    if (n.textChars > 0) {
      add(n.cs.color, n, Math.min(n.textChars, 200) / 4);
    }
    add(n.cs.backgroundColor, n, Math.sqrt(n.rect.width * n.rect.height) / 3);
  }
  const total = [...w.values()].reduce((s, v) => s + v.weight, 0) || 1;
  return [...w.entries()].map(([bucket, v]) => ({ bucket, share: v.weight / total, sample: v.sample })).sort((a, b) => b.share - a.share);
}

type SheetScan = { readable: boolean; rules: CSSRule[] };

function flatRules(rules: CSSRuleList, out: CSSRule[]) {
  for (const r of Array.from(rules)) {
    out.push(r);
    const nested = (r as CSSGroupingRule).cssRules;
    if (nested) {
      flatRules(nested, out);
    }
  }
}

function sheetScan(doc: Document): SheetScan {
  const rules: CSSRule[] = [];
  let readable = true;
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      flatRules(sheet.cssRules, rules);
    } catch {
      readable = false;
    }
  }
  return { readable, rules };
}

const widthsOf = (n: Node) => Math.round(n.rect.width);

const CORE_DEFS: readonly RuleDef[] = [
  {
    id: 'type-title-ratio',
    category: 'typography',
    title: 'Title to subtitle size ratio',
    max: 4,
    why: 'Adjacent type steps sit on a modular scale of about 1.2–1.5, and display titles over a subtitle reach 2–5×. Below 1.2 the two read as one level; far above 6 they stop relating.',
    fix: 'Set the subtitle one or two scale steps under the title (title ÷ subtitle between 1.2 and 6).',
    sources: 'Refactoring UI; Carbon type scale; Material 3 type scale',
    run: (c) => {
      const p = titleAndSubtitle(c);
      if (!p) {
        return OK;
      }
      const ratio = p.title.fs / p.sub.fs;
      const f = ratio < 1.2 ? (1.2 - ratio) / 0.2 + 0.5 : ratio > 6 ? 0.5 : 0;
      return pass(f, `${p.title.fs}px title / ${p.sub.fs}px subtitle = ${r1(ratio)}× (target 1.2–6)`, sel(p.title));
    }
  },
  {
    id: 'type-subtitle-variant',
    category: 'typography',
    title: 'Subtitle is a distinct variant',
    max: 4,
    why: 'A subtitle must differ from the title in more than size: lighter weight, muted colour, or uppercase with tracking. Otherwise two competing headlines.',
    fix: 'Give the subtitle a lighter weight or a muted neutral, and keep it smaller than the title.',
    sources: 'Refactoring UI (hierarchy via size, weight, colour); Primer typography; Polaris text variants',
    run: (c) => {
      const p = titleAndSubtitle(c);
      if (!p) {
        return OK;
      }
      const dw = weightOf(p.title) - weightOf(p.sub);
      const dl = Math.abs(luminance(parseColor(p.title.cs.color)) - luminance(parseColor(p.sub.cs.color)));
      const caps = isCaps(p.sub) && trackOf(p.sub) >= 0.04;
      const distinct = dw >= 100 || dl >= 0.08 || caps || p.sub.fs <= p.title.fs * 0.6;
      return pass(distinct ? 0 : 1, `subtitle ${p.sub.fs}px/${weightOf(p.sub)} ${hex(parseColor(p.sub.cs.color))} vs title ${p.title.fs}px/${weightOf(p.title)} ${hex(parseColor(p.title.cs.color))}`, sel(p.sub));
    }
  },
  {
    id: 'type-eyebrow',
    category: 'typography',
    title: 'Eyebrow or overline styled as one',
    max: 3,
    why: 'A small line above a heading reads as an eyebrow only if it is uppercase with 5–12% tracking, or clearly muted or accent coloured. Plain small text above a title looks like a mistake.',
    fix: 'Uppercase it with letter-spacing 0.05–0.12em, or colour it muted or accent.',
    sources: "Butterick's Practical Typography (letterspacing caps 5–12%); Material 3 overline/label; Carbon label",
    run: (c) => {
      const flawed = heads(c).map((h) => ({ h, e: eyebrowOf(c, h) })).filter((x) => x.e && x.h.rect.top < c.viewportH * 3).filter((x) => {
        const e = x.e as Node;
        const styled = (isCaps(e) && trackOf(e) >= 0.04) || chroma(parseColor(e.cs.color)) > 60 || luminance(parseColor(e.cs.color)) - luminance(parseColor(x.h.cs.color)) > 0.1 || weightOf(e) - weightOf(x.h) >= 100;
        return !styled;
      });
      const total = heads(c).filter((h) => eyebrowOf(c, h)).length;
      if (!total) {
        return OK;
      }
      const w = flawed[0];
      return pass(flawed.length / total, w ? `"${(w.e as Node).el.textContent?.trim().slice(0, 24)}" ${(w.e as Node).fs}px, tracking ${em(trackOf(w.e as Node))}, not caps or muted (${flawed.length} of ${total})` : '', w ? sel(w.e as Node) : '');
    }
  },
  {
    id: 'type-eyebrow-gap',
    category: 'typography',
    title: 'Eyebrow sits closer to the title than the title to the body',
    max: 2,
    why: 'Proximity: an eyebrow belongs to its heading, so the gap eyebrow to title must be smaller than title to following text.',
    fix: 'Make the eyebrow-to-title gap smaller than the title-to-body gap.',
    sources: 'Refactoring UI (group by proximity); Apple HIG layout (related items close)',
    run: (c) => {
      for (const h of heads(c)) {
        const e = eyebrowOf(c, h);
        const next = h.el.nextElementSibling;
        if (!e || !next) {
          continue;
        }
        const above = h.rect.top - e.rect.bottom;
        const below = next.getBoundingClientRect().top - h.rect.bottom;
        if (above > below + 4 && above > 4) {
          return pass(0.8, `eyebrow→title ${Math.round(above)}px, title→body ${Math.round(below)}px`, sel(h));
        }
      }
      return OK;
    }
  },
  {
    id: 'type-leading-relation',
    category: 'typography',
    title: 'Heading leading tighter than body leading',
    max: 4,
    why: 'Line-height is proportional: large type needs less leading than small type. Headings within 0.7–1.3 and at least 0.15 tighter than body read as one system.',
    fix: 'Set headings to line-height 0.9–1.15 and keep body at 1.4–1.7.',
    sources: 'Refactoring UI (line-height is proportional); GOV.UK typography; Primer/Atlassian token pairs',
    run: (c) => {
      const b = body(c);
      const hs = heads(c).filter((h) => h.fs >= 24);
      if (!b.length || !hs.length) {
        return OK;
      }
      const bl = median(b.map(lhOf));
      const bad = hs.filter((h) => lhOf(h) > bl - 0.15 && lhOf(h) >= 1.15);
      return pass(bad.length / hs.length, `heading ${r1(lhOf(bad[0] ?? hs[0]))}× at ${(bad[0] ?? hs[0]).fs}px vs body ${r1(bl)}× (${bad.length} of ${hs.length} headings)`, sel(bad[0] ?? hs[0]));
    }
  },
  {
    id: 'type-display-tracking',
    category: 'typography',
    title: 'Negative tracking on display text',
    max: 5,
    why: 'Type at 32px and above looks loose with default spacing. Published scales tighten it: −0.005em at 28px down to −0.025em at 60px (Radix), up to −0.06em in display work.',
    fix: 'Add letter-spacing of about −0.02em to −0.04em on headings of 32px or more, tighter as the size grows.',
    sources: 'Radix Themes typography scale; Refactoring UI (use letter-spacing effectively); Butterick (remove spacing at large sizes)',
    run: (c) => {
      const optical = /^(sf pro|sf ui|-apple-system|system-ui|blinkmacsystemfont|\.sf|helvetica neue)/;
      const big = displayText(c.nodes).filter((d) => d.fs >= DISPLAY_BIG && !optical.test(d.family));
      if (!big.length) {
        return OK;
      }
      const bad = big.filter((d) => d.tracking > -0.004);
      const w = [...bad].sort((a, b) => b.fs - a.fs)[0];
      return pass(bad.length / big.length, w ? `${w.selector}: ${w.fs}px, letter-spacing ${em(w.tracking)}, line-height ${r1(w.lineHeight)} (Radix-style need ≤ ${em(requiredTracking(w.fs))}; ${bad.length} of ${big.length} display blocks)` : '', w?.selector ?? '');
    }
  },
  {
    id: 'type-caps-tracking',
    category: 'typography',
    title: 'Positive tracking on small caps text',
    max: 3,
    why: 'Capitals and small text need extra space: 5–12% (0.05–0.12em) for all caps, per the established typographic rule.',
    fix: 'Add letter-spacing 0.05–0.12em to uppercase labels.',
    sources: "Butterick (letterspacing: all caps +5–12%); Material 3 label tracking; Radix (positive tracking at 12px)",
    run: (c) => {
      const caps = text(c).filter((n) => n.fs <= 16 && n.textChars >= 3 && n.fs >= 11 && !n.el.closest('a, button, nav, header, footer') && (n.el.textContent ?? '').trim().includes(' ') && (isCaps(n) || ((n.el.textContent ?? '').trim().length >= 3 && (n.el.textContent ?? '') === (n.el.textContent ?? '').toUpperCase() && /[A-Z]{3}/.test(n.el.textContent ?? ''))));
      if (!caps.length) {
        return OK;
      }
      const bad = caps.filter((n) => trackOf(n) < 0.04);
      return pass(bad.length / caps.length, `${bad[0] ? `"${(bad[0].el.textContent ?? '').trim().slice(0, 20)}" ${bad[0].fs}px at ${em(trackOf(bad[0]))}` : ''} (${bad.length} of ${caps.length} caps labels under 0.04em)`, bad[0] ? sel(bad[0]) : '');
    }
  },
  {
    id: 'type-weight-contrast',
    category: 'typography',
    title: 'Weight or size contrast heading vs body',
    max: 3,
    why: 'Headings separate from body by weight (≥150–200 apart) or by size (≥1.5×). Both close to body and the hierarchy flattens.',
    fix: 'Use 600/700 headings over 400 body, or enlarge headings to at least double the body size.',
    sources: 'Refactoring UI (weight 400/500 vs 600/700); Atlassian typography (bold headings, regular body); Primer weights',
    run: (c) => {
      const hs = heads(c).filter((h) => h.fs >= 20);
      const b = body(c);
      if (!hs.length || !b.length) {
        return OK;
      }
      const hw = median(hs.map(weightOf));
      const bw = median(b.map(weightOf));
      const size = median(hs.map((h) => h.fs)) / median(b.map((n) => n.fs));
      return pass(hw - bw >= 150 || size >= 1.5 ? 0 : 1, `heading weight ${hw} / body ${bw}, heading size ${r1(size)}× body`, sel(hs[0]));
    }
  },
  {
    id: 'type-body-size',
    category: 'typography',
    title: 'Body text 16–18px',
    max: 4,
    why: 'Body copy starts at 16px (Primer, Geist, Carbon); Apple uses 17pt, GOV.UK 19px, Butterick 15–25px on the web.',
    fix: 'Set paragraph text to 16–18px.',
    sources: 'Apple HIG typography (17pt default); Carbon (16px base); GOV.UK (19px); Butterick point size (15–25px)',
    run: (c) => {
      const b = body(c).filter((n) => !inChrome(n) && n.tag === 'p');
      if (b.length < 3) {
        return OK;
      }
      const m = median(b.map((n) => n.fs));
      return pass(m >= 16 ? 0 : m >= 15 ? 0.5 : 1, `median paragraph size ${r1(m)}px (target 16–18)`, sel(b[0]));
    }
  },
  {
    id: 'type-measure',
    category: 'typography',
    title: 'Measure of 45–75 characters (up to 90)',
    max: 3,
    why: 'The median paragraph should hold 45–75 characters per line; 90 is the ceiling. Longer and the eye loses the next line.',
    fix: 'Cap paragraph max-width near 65ch.',
    sources: 'Butterick (45–90 characters); Primer (≈80 or fewer); Carbon; GOV.UK (max line width)',
    run: (c) => {
      const paras = body(c).filter((n) => n.textChars >= 100 && n.fs >= 14 && n.tag === 'p');
      if (!paras.length) {
        return OK;
      }
      const cpl = paras.map((n) => (n.rect.width - px(n.cs.paddingLeft) - px(n.cs.paddingRight)) / (n.fs * 0.5));
      const m = median(cpl);
      return pass(m > 90 ? 1 : m > 75 ? 0.4 : m < 40 ? 0.6 : 0, `median ~${Math.round(m)} characters per line (target 45–75)`, sel(paras[0]));
    }
  },
  {
    id: 'type-para-spacing',
    category: 'typography',
    title: 'Consistent paragraph spacing',
    max: 2,
    why: 'Paragraph gaps come from one or two tokens (Atlassian 8/12/16). More than three different gaps means no rhythm.',
    fix: 'Use a single paragraph margin token.',
    sources: 'Atlassian typography (paragraph spacing per body size); GOV.UK typography',
    run: (c) => {
      const ps = c.nodes.filter((n) => n.tag === 'p' && n.textChars >= 40);
      const gaps = new Set(ps.map((n) => Math.round(px(n.cs.marginBottom) / 2) * 2));
      return pass(gaps.size > 3 ? (gaps.size - 3) / 3 : 0, `${gaps.size} different paragraph margins: ${[...gaps].sort((a, b) => a - b).join(', ')}px`, ps[0] ? sel(ps[0]) : '');
    }
  },
  {
    id: 'type-subtitle-width',
    category: 'typography',
    title: 'Subtitle narrower than the title block',
    max: 2,
    why: 'A subtitle wider than the headline above it breaks the shape of the block and pushes the measure past 75 characters.',
    fix: 'Give the subtitle a max-width of about 60ch, not wider than the title.',
    sources: 'Refactoring UI (limit paragraph width); Butterick line length',
    run: (c) => {
      const p = titleAndSubtitle(c);
      if (!p || p.sub.rect.width <= p.title.rect.width * 1.1) {
        return OK;
      }
      return pass(0.7, `subtitle ${widthsOf(p.sub)}px wide vs title ${widthsOf(p.title)}px`, sel(p.sub));
    }
  },
  {
    id: 'type-weights',
    category: 'typography',
    title: 'At most three font weights',
    max: 3,
    why: 'Systems ship 3–4 weights (Regular, Medium, Bold). More blurs the hierarchy.',
    fix: 'Limit text to 400, 500/600 and 700.',
    sources: 'Apple HIG typography (limit weights); Primer (weight tokens); Polaris weights',
    run: (c) => {
      const t = text(c);
      const total = t.reduce((s, n) => s + n.textChars, 0) || 1;
      const by = new Map<number, number>();
      t.forEach((n) => by.set(weightOf(n), (by.get(weightOf(n)) ?? 0) + n.textChars));
      const used = [...new Set([...by.entries()].filter(([, w]) => w / total >= 0.03).map(([k]) => Math.round(k / 100) * 100))].sort();
      return pass(used.length > 3 ? (used.length - 3) / 3 : 0, `${used.length} weights in use: ${used.join(', ')}`, t[0] ? sel(t[0]) : '');
    }
  },
  {
    id: 'type-min-size',
    category: 'typography',
    title: 'No text under 12px',
    max: 3,
    why: 'Carbon starts its scale at 12px; Apple sets 11pt as the floor. Smaller text fails legibility.',
    fix: 'Raise captions and legal text to 12px or more.',
    sources: 'Carbon type scale (12px floor); Apple HIG (11pt minimum); Atlassian (12px smallest)',
    run: (c) => {
      const t = text(c).filter((n) => !n.el.closest('[aria-hidden="true"], figure, [role="img"], svg'));
      const total = t.reduce((s, n) => s + n.textChars, 0) || 1;
      const small = t.filter((n) => n.fs < 12);
      const share = small.reduce((s, n) => s + n.textChars, 0) / total;
      return pass(share > 0.03 ? Math.min(1, share * 6) : 0, `${Math.round(share * 100)}% of text under 12px${small[0] ? ` (${small[0].fs}px)` : ''}`, small[0] ? sel(small[0]) : '');
    }
  },
  {
    id: 'colour-one-accent',
    category: 'colour',
    title: 'One primary accent hue',
    max: 5,
    why: 'Design systems define one brand hue and neutrals; semantic colours are additional. More than two hues each holding over 12% of the colour in use reads as a rainbow.',
    fix: 'Keep one accent (plus at most one supporting hue) and move the rest to neutrals.',
    sources: 'Radix Colors (one accent scale + gray); Primer color; Carbon (single interactive blue); Refactoring UI palette',
    run: (c) => {
      const hues = hueShares(c).filter((h) => h.share >= 0.12);
      return pass(hues.length > 3 ? (hues.length - 3) / 2 : 0, `${hues.length} hues above 12% of colour: ${hues.map((h) => `${h.bucket * 30}° ${Math.round(h.share * 100)}%`).join(', ')}`, hues[2] ? sel(hues[2].sample) : '');
    }
  },
  {
    id: 'colour-neutral-ramp',
    category: 'colour',
    title: 'A neutral ramp of at least four steps',
    max: 3,
    why: 'Text, surfaces and borders use distinct grey steps (Radix 12 steps, Carbon gray 10–100). Only black and white leaves no secondary text or border tone.',
    fix: 'Define neutrals for text-secondary, surface, border (four or more lightness steps).',
    sources: 'Radix Colors (steps 1–12); Carbon color tokens; Refactoring UI (8–10 greys)',
    run: (c) => {
      const t = neutralTiers(c);
      return pass(t.size >= 4 ? 0 : (4 - t.size) / 3, `${t.size} neutral lightness steps in use`, 'document');
    }
  },
  {
    id: 'colour-pure-black',
    category: 'colour',
    title: 'No pure #000 text on #fff',
    max: 2,
    why: 'Pure black on pure white is the harshest pair. Systems use near-black (Radix step 12, Apple label colour, GOV.UK #0b0c0c).',
    fix: 'Use a near-black such as #111 or #1d1d1f for body text.',
    sources: 'Refactoring UI (do not use pure black); Radix step 12; Apple HIG color; GOV.UK text colour #0b0c0c',
    run: (c) => {
      const t = text(c);
      const total = t.reduce((s, n) => s + n.textChars, 0) || 1;
      const hard = t.filter((n) => {
        const col = parseColor(n.cs.color);
        const bg = backdrop(n.el);
        return col.r + col.g + col.b === 0 && !!bg && bg.r + bg.g + bg.b >= 750;
      });
      const share = hard.reduce((s, n) => s + n.textChars, 0) / total;
      return pass(share > 0.4 ? 1 : 0, `${Math.round(share * 100)}% of text is #000 on #fff`, hard[0] ? sel(hard[0]) : '');
    }
  },
  {
    id: 'colour-dark-mode',
    category: 'colour',
    title: 'Dark mode support',
    max: 2,
    why: 'Apple, Material, Radix and Primer ship light and dark themes via prefers-color-scheme or color-scheme.',
    fix: 'Add a prefers-color-scheme: dark theme or declare color-scheme.',
    sources: 'Apple HIG dark mode; Material 3 color roles; Primer color modes; Radix dark scales; MDN prefers-color-scheme',
    run: (c) => {
      const s = sheetScan(c.doc);
      const dark = s.rules.some((r) => /prefers-color-scheme:\s*dark/.test((r as CSSMediaRule).conditionText ?? (r as CSSMediaRule).media?.mediaText ?? '') || /color-scheme:[^;]*dark/.test(r.cssText.slice(0, 400)));
      const meta = c.doc.querySelector('meta[name="color-scheme"]');
      const scheme = getComputedStyle(c.doc.documentElement).colorScheme;
      if (dark || meta || /dark/.test(scheme)) {
        return OK;
      }
      return s.readable ? pass(1, 'no prefers-color-scheme: dark rule or color-scheme found', 'document') : OK;
    }
  },
  {
    id: 'colour-text-tones',
    category: 'colour',
    title: 'Few text colours',
    max: 3,
    why: 'Text uses two or three tones: primary, secondary, disabled/accent (Radix 11/12, Carbon text-primary/secondary/helper).',
    fix: 'Collapse the text colours to primary, secondary and one accent.',
    sources: 'Carbon color tokens (text-primary/secondary/helper); Radix steps 11–12; Primer fg tokens',
    run: (c) => {
      const t = tones(c, () => true);
      const total = t.reduce((s, n) => s + n.textChars, 0) || 1;
      const by = new Map<string, number>();
      t.forEach((n) => {
        const col = parseColor(n.cs.color);
        const k = `${Math.round(col.r / 24)}.${Math.round(col.g / 24)}.${Math.round(col.b / 24)}`;
        by.set(k, (by.get(k) ?? 0) + n.textChars);
      });
      const used = [...by.values()].filter((w) => w / total >= 0.02).length;
      return pass(used > 5 ? (used - 5) / 4 : 0, `${used} text colours above 2% of text`, t[0] ? sel(t[0]) : '');
    }
  },
  {
    id: 'colour-accent-on-text-contrast',
    category: 'colour',
    title: 'Interactive colour keeps 3:1 against its surface',
    max: 2,
    why: 'The brand/interactive colour must stay visible as a UI colour: 3:1 against the surface (WCAG non-text contrast).',
    fix: 'Darken the accent until it reaches 3:1 on its surface.',
    sources: 'WCAG 2.2 SC 1.4.11 Non-text Contrast; Carbon interactive blue; Primer accent',
    run: (c) => {
      const bs = buttons(c.nodes).filter((n) => parseColor(n.cs.backgroundColor).a > 0.5 && chroma(parseColor(n.cs.backgroundColor)) > 60);
      const weak = bs.filter((n) => {
        const under = backdrop(n.el.parentElement);
        return under ? contrast(parseColor(n.cs.backgroundColor), under) < 3 : false;
      });
      return pass(bs.length ? weak.length / bs.length : 0, `${weak.length} of ${bs.length} accent buttons under 3:1 on their surface`, weak[0] ? sel(weak[0]) : '');
    }
  },
  {
    id: 'space-8pt',
    category: 'spacing',
    title: 'Large spacing on the 8pt grid',
    max: 4,
    why: 'Apple and Material work on an 8pt grid; Atlassian uses an 8px base. From 32px up, values should be multiples of 8.',
    fix: 'Round paddings, margins and gaps of 16px or more to multiples of 8.',
    sources: 'Apple HIG layout; Material 3 layout (8dp grid); Atlassian spacing (space.100 = 8px)',
    run: (c) => {
      let total = 0;
      let off = 0;
      let sample: Node | null = null;
      for (const n of c.nodes) {
        for (const p of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight', 'marginTop', 'marginBottom', 'rowGap', 'columnGap'] as const) {
          const v = px(n.cs[p]);
          if (v < 32 || v > 160) {
            continue;
          }
          total += 1;
          if (Math.abs(v / 8 - Math.round(v / 8)) > 0.06) {
            off += 1;
            sample ??= n;
          }
        }
      }
      const share = total ? off / total : 0;
      return pass(share > 0.6 ? (share - 0.6) / 0.4 : 0, `${Math.round((1 - share) * 100)}% of spacing from 32px up is a multiple of 8 (${total} values)`, sample ? sel(sample) : '');
    }
  },
  {
    id: 'space-proximity',
    category: 'spacing',
    title: 'More space above a heading than below it',
    max: 5,
    why: 'Gestalt proximity: a heading belongs to the text it introduces, so the space above it must exceed the space below.',
    fix: 'Increase the margin before section headings, or reduce the gap to their body.',
    sources: 'Refactoring UI (space between groups > within); Apple HIG (related items grouped); Material 3 layout',
    run: (c) => {
      const hs = heads(c).filter((h) => h.tag !== 'h1' && h.fs >= 18);
      const tested = hs.map((h) => {
        const prev = h.el.previousElementSibling?.getBoundingClientRect();
        const next = h.el.nextElementSibling?.getBoundingClientRect();
        return prev && next ? { h, above: h.rect.top - prev.bottom, below: next.top - h.rect.bottom } : null;
      }).filter((x): x is { h: Node; above: number; below: number } => !!x && x.below > 0);
      if (tested.length < 2) {
        return OK;
      }
      const bad = tested.filter((t) => t.above + 2 < t.below);
      const w = bad[0];
      return pass(bad.length / tested.length > 0.25 ? bad.length / tested.length : 0, w ? `${bad.length} of ${tested.length} headings: ${Math.round(w.above)}px above vs ${Math.round(w.below)}px below` : '', w ? sel(w.h) : '');
    }
  },
  {
    id: 'space-section-rhythm',
    category: 'spacing',
    title: 'Section padding repeats',
    max: 4,
    why: 'Sections share a handful of vertical paddings (e.g. 64/96). Many different values show no rhythm.',
    fix: 'Pick two or three section paddings and reuse them.',
    sources: 'GOV.UK spacing scale; Atlassian spacing tokens; Refactoring UI (limited spacing system)',
    run: (c) => {
      const secs = c.nodes.filter((n) => (n.tag === 'section' || (n.el.parentElement?.tagName === 'MAIN' && n.tag === 'div')) && n.rect.height > 200);
      const pads = secs.map((n) => Math.max(px(n.cs.paddingTop), px(n.cs.marginTop))).filter((v) => v >= 32).map((v) => Math.round(v / 8) * 8);
      const distinct = new Set(pads);
      if (pads.length < 3) {
        return OK;
      }
      return pass(distinct.size > 3 ? (distinct.size - 3) / 4 : 0, `${distinct.size} different section paddings in ${pads.length} sections: ${[...distinct].sort((a, b) => a - b).join(', ')}px`, secs[0] ? sel(secs[0]) : '');
    }
  },
  {
    id: 'space-gutter',
    category: 'spacing',
    title: 'Page gutter of at least 16px',
    max: 4,
    why: 'Content never touches the screen edge: Apple margins 16–20pt, Material 16–24dp.',
    fix: 'Add 16–24px horizontal padding to the page container.',
    sources: 'Apple HIG layout (margins); Material 3 layout (margins 16/24dp); GOV.UK (15px gutters)',
    run: (c) => {
      const t = c.nodes.filter((n) => n.textChars >= 12 && n.cs.position !== 'fixed' && n.rect.width < c.viewport - 8);
      const tight = t.filter((n) => n.rect.left < 16 || c.viewport - n.rect.right < 16);
      const share = t.length ? tight.length / t.length : 0;
      return pass(share > 0.05 ? Math.min(1, share * 3) : 0, `${Math.round(share * 100)}% of text blocks closer than 16px to a screen edge`, tight[0] ? sel(tight[0]) : '');
    }
  },
  {
    id: 'space-container',
    category: 'spacing',
    title: 'Container width 960–1440px',
    max: 3,
    why: 'Content containers cap between 960 and 1440 (GOV.UK 960, Primer 1280, Material 1440 breakpoint).',
    fix: 'Cap the main container near 1200px.',
    sources: 'GOV.UK layout (960px); Primer (1280px); Material 3 window size classes',
    run: (c) => {
      const w = c.nodes.filter((n) => n.cs.maxWidth !== 'none' && px(n.cs.maxWidth) >= 480 && px(n.cs.maxWidth) <= 2400 && n.rect.width >= 480 && Math.abs(n.rect.left - (c.viewport - n.rect.right)) < 6).map((n) => ({ n, w: n.rect.width }));
      if (!w.length) {
        return OK;
      }
      const best = w.sort((a, b) => b.w - a.w)[0];
      return pass(best.w > 1440 ? 0.7 : 0, `widest centred container ${Math.round(best.w)}px (target ≤1440)`, sel(best.n));
    }
  },
  {
    id: 'space-gap-scale',
    category: 'spacing',
    title: 'Few grid and flex gaps',
    max: 3,
    why: 'Gutters come from a short list (Atlassian 8/12/16/24/32). More than ten distinct gaps (Atlassian ships fourteen tokens) means improvisation.',
    fix: 'Replace one-off gaps with the nearest scale value.',
    sources: 'Atlassian spacing tokens; GOV.UK spacing scale; Material 3 (16/24 gutters)',
    run: (c) => {
      const gaps = new Set<number>();
      c.nodes.forEach((n) => {
        [n.cs.columnGap, n.cs.rowGap].forEach((g) => {
          const v = Math.round(px(g));
          if (v > 0) {
            gaps.add(v);
          }
        });
      });
      return pass(gaps.size > 10 ? (gaps.size - 10) / 10 : 0, `${gaps.size} distinct gaps: ${[...gaps].sort((a, b) => a - b).join(', ')}px`, 'document');
    }
  },
  {
    id: 'space-line-height-grid',
    category: 'spacing',
    title: 'Line heights on a 4px baseline',
    max: 2,
    why: 'Primer, Atlassian and Carbon give every line-height as a multiple of 4px so text stacks on the grid.',
    fix: 'Round line-heights to 20/24/28/32px.',
    sources: 'Primer typography (4px grid); Atlassian typography; Carbon type scale',
    run: (c) => {
      const t = text(c).filter((n) => n.cs.lineHeight !== 'normal' && n.textChars >= 20);
      if (t.length < 5) {
        return OK;
      }
      const off = t.filter((n) => Math.abs(px(n.cs.lineHeight) / 4 - Math.round(px(n.cs.lineHeight) / 4)) > 0.13);
      const share = off.length / t.length;
      return pass(share > 0.6 ? (share - 0.6) / 0.4 : 0, `${Math.round((1 - share) * 100)}% of line-heights are multiples of 4px`, off[0] ? sel(off[0]) : '');
    }
  },
  {
    id: 'hier-one-primary',
    category: 'hierarchy',
    title: 'One primary action in the first view',
    max: 5,
    why: 'Each view has one primary action. Three or more strong filled buttons in the first screen split attention.',
    fix: 'Keep one filled primary button; demote others to outline or text.',
    sources: 'Polaris (one primary action per page); Primer button hierarchy; Material 3 (one FAB/primary); Carbon button usage',
    run: (c) => {
      const strong = buttons(c.nodes).filter((n) => n.rect.top < c.viewportH && n.rect.bottom > 0 && !inChrome(n) && emphasis(n) >= 2);
      return pass(strong.length > 2 ? (strong.length - 2) / 3 : 0, `${strong.length} strong buttons in the first view: ${strong.slice(0, 4).map(labelOf).map((l) => `"${l}"`).join(', ')}`, strong[2] ? sel(strong[2]) : '');
    }
  },
  {
    id: 'hier-secondary-distinct',
    category: 'hierarchy',
    title: 'Secondary action looks different from primary',
    max: 4,
    why: 'Neighbouring buttons need distinct variants: filled primary, outlined or quiet secondary, text tertiary.',
    fix: 'Switch the second button to an outline or ghost variant.',
    sources: 'Primer (primary/secondary/invisible); Polaris button variants; Atlassian (primary/default/subtle); Carbon (primary/secondary/tertiary/ghost)',
    run: (c) => {
      const fold = buttons(c.nodes).filter((n) => n.rect.top < c.viewportH && n.rect.bottom > 0 && !inChrome(n));
      const byParent = new Map<Element, Node[]>();
      fold.forEach((n) => n.el.parentElement && byParent.set(n.el.parentElement, [...(byParent.get(n.el.parentElement) ?? []), n]));
      for (const group of byParent.values()) {
        if (group.length < 2) {
          continue;
        }
        const sig = (n: Node) => `${n.cs.backgroundColor}|${n.cs.color}|${n.cs.borderTopColor}|${n.cs.borderTopWidth}`;
        if (group.every((n) => sig(n) === sig(group[0])) && group.every((n) => emphasis(n) >= 2)) {
          return pass(1, `${group.length} identical filled buttons side by side: ${group.map(labelOf).map((l) => `"${l}"`).join(', ')}`, sel(group[0]));
        }
      }
      return OK;
    }
  },
  {
    id: 'hier-h1-largest',
    category: 'hierarchy',
    title: 'The h1 is the largest text',
    max: 4,
    why: 'Heading levels map to visual sizes: h1 is the largest type on the page unless a display figure is decorative.',
    fix: 'Make the h1 the largest heading, or demote the bigger text to a non-heading.',
    sources: 'Primer typography (semantic headings, do not reorder for styling); GOV.UK headings; Refactoring UI hierarchy',
    run: (c) => {
      const h1 = c.nodes.find((n) => n.tag === 'h1' && n.textChars > 0 && n.rect.width > 8 && n.rect.height > 8);
      if (!h1) {
        return OK;
      }
      const bigger = heads(c).filter((h) => h.tag !== 'h1' && h.fs > h1.fs * 1.1);
      return pass(bigger.length ? 0.8 : 0, bigger[0] ? `${bigger[0].tag} ${bigger[0].fs}px bigger than h1 ${h1.fs}px` : '', bigger[0] ? sel(bigger[0]) : '');
    }
  },
  {
    id: 'hier-levels-distinct',
    category: 'hierarchy',
    title: 'Heading levels step down visibly',
    max: 3,
    why: 'Each heading level is at least 1.1× its child. A flat run of equal sizes hides structure.',
    fix: 'Give h2, h3 and h4 distinct sizes on the type scale.',
    sources: 'Atlassian heading tokens (xxlarge→xxsmall); Carbon heading steps; Apple HIG (hierarchy through size)',
    run: (c) => {
      const lv = new Map<number, number[]>();
      heads(c).forEach((h) => lv.set(Number(h.tag[1]), [...(lv.get(Number(h.tag[1])) ?? []), h.fs]));
      const keys = [...lv.keys()].sort();
      const flat: string[] = [];
      for (let i = 1; i < keys.length; i++) {
        const a = median(lv.get(keys[i - 1])!);
        const b = median(lv.get(keys[i])!);
        if (a / b < 1.1 && a >= b * 0.95) {
          flat.push(`h${keys[i - 1]} ${a}px / h${keys[i]} ${b}px`);
        }
      }
      return pass(flat.length / Math.max(1, keys.length - 1), flat.slice(0, 2).join('; '), 'headings');
    }
  },
  {
    id: 'hier-h1-size',
    category: 'hierarchy',
    title: 'h1 at least 32px on desktop',
    max: 3,
    why: 'A page title needs presence: Apple Large Title 34pt, Atlassian xxlarge 32px, Geist headings 32–72px.',
    fix: 'Set the h1 to 32px or more.',
    sources: 'Apple HIG typography (large title 34pt); Atlassian heading.xxlarge; Geist heading scale',
    run: (c) => {
      const h1 = c.nodes.find((n) => n.tag === 'h1' && n.textChars > 0 && n.rect.width > 8 && n.rect.height > 8);
      if (!h1 || c.viewport < 768) {
        return OK;
      }
      return pass(h1.fs >= 32 ? 0 : h1.fs >= 24 ? 0.5 : 1, `h1 is ${h1.fs}px (target ≥32)`, sel(h1));
    }
  },
  {
    id: 'hier-h1-fold',
    category: 'hierarchy',
    title: 'h1 visible in the first view',
    max: 3,
    why: 'The first screen states what the page is. An h1 below the fold leaves the first view without a title.',
    fix: 'Move the h1 into the first viewport.',
    sources: 'GOV.UK (one h1 at top of main); Apple HIG (clear titles); Refactoring UI (hierarchy)',
    run: (c) => {
      const h1 = c.nodes.find((n) => n.tag === 'h1' && n.textChars > 0 && n.rect.width > 8 && n.rect.height > 8);
      if (!h1) {
        return OK;
      }
      return pass(h1.rect.top < c.viewportH ? 0 : 1, `h1 top at ${Math.round(h1.rect.top)}px, viewport ${c.viewportH}px`, sel(h1));
    }
  },
  {
    id: 'cons-control-heights',
    category: 'consistency',
    title: 'Control heights from a short set',
    max: 4,
    why: 'Buttons and inputs sit on 32/40/48 (Atlassian 32/40, Primer 28/32/40, Carbon 32/40/48). More than four heights is improvised.',
    fix: 'Round buttons and inputs to 32, 40 or 48px.',
    sources: 'Carbon button sizes (32/40/48); Atlassian button heights; Primer button sizes; Material 3 (40dp)',
    run: (c) => {
      const ctrls = [...buttons(c.nodes), ...c.nodes.filter((n) => n.tag === 'input' && !/hidden|checkbox|radio/.test((n.el as HTMLInputElement).type) || n.tag === 'select')].filter((n) => n.rect.height <= 80);
      const hs = new Map<number, Node>();
      ctrls.forEach((n) => hs.set(Math.round(n.rect.height / 4) * 4, n));
      return pass(hs.size > 4 ? (hs.size - 4) / 3 : 0, `${hs.size} control heights: ${[...hs.keys()].sort((a, b) => a - b).join(', ')}px`, [...hs.values()][3] ? sel([...hs.values()][3]) : '');
    }
  },
  {
    id: 'cons-radius-scale',
    category: 'consistency',
    title: 'Corner radii form a short scale',
    max: 3,
    why: 'Radius tokens come in 3–6 steps (Primer 3/6/12, Radix six steps).',
    fix: 'Collapse radii to small, medium, large and pill.',
    sources: 'Primer border radius; Radix radius scale; Material 3 shape scale',
    run: (c) => {
      const r = new Map<number, Node>();
      c.nodes.filter((n) => px(n.cs.borderTopLeftRadius) > 0 && n.rect.width > 40 && (parseColor(n.cs.backgroundColor).a > 0.3 || px(n.cs.borderTopWidth) > 0)).forEach((n) => {
        const v = Math.round(px(n.cs.borderTopLeftRadius));
        r.set(v >= 100 ? 100 : v, n);
      });
      return pass(r.size > 6 ? (r.size - 6) / 4 : 0, `${r.size} corner radii: ${[...r.keys()].sort((a, b) => a - b).join(', ')}px`, 'document');
    }
  },
  {
    id: 'cons-icon-sizes',
    category: 'consistency',
    title: 'Icon sizes from a short set',
    max: 3,
    why: 'Icons use 16/20/24/32 (Material 24dp, Carbon 16/20/24/32, Primer 16/24).',
    fix: 'Snap icons to 16, 20, 24 or 32px.',
    sources: 'Material 3 icons (24dp); Carbon icons; Primer octicons (16/24)',
    run: (c) => {
      const sizes = new Map<number, Node>();
      c.nodes.filter((n) => (n.tag === 'svg' || n.tag === 'img') && n.rect.width >= 12 && n.rect.width <= 64 && Math.abs(n.rect.width - n.rect.height) <= 1).forEach((n) => sizes.set(Math.round(n.rect.width / 2) * 2, n));
      return pass(sizes.size > 6 ? (sizes.size - 6) / 4 : 0, `${sizes.size} icon sizes: ${[...sizes.keys()].sort((a, b) => a - b).join(', ')}px`, 'document');
    }
  },
  {
    id: 'cons-shadow-scale',
    category: 'consistency',
    title: 'At most six elevation levels',
    max: 3,
    why: 'Elevation is a short ladder: Material levels 0–5, Atlassian 4, Primer 4.',
    fix: 'Reduce box-shadows to a ladder of six or fewer.',
    sources: 'Material 3 elevation (levels 0–5); Atlassian elevation tokens; Primer shadows',
    run: (c) => {
      const s = new Set(c.nodes.map((n) => n.cs.boxShadow).filter((v) => v && v !== 'none'));
      return pass(s.size > 6 ? (s.size - 6) / 6 : 0, `${s.size} distinct box-shadows`, 'document');
    }
  },
  {
    id: 'cons-border-width',
    category: 'consistency',
    title: 'At most three border widths',
    max: 2,
    why: 'Systems use 1px and 2px (focus/selected) borders, rarely a third.',
    fix: 'Standardise on 1px and 2px borders.',
    sources: 'Primer border width; Carbon (1px subtle, 2px focus); Radix border steps',
    run: (c) => {
      const w = new Set(c.nodes.map((n) => px(n.cs.borderTopWidth)).filter((v) => v > 0));
      return pass(w.size > 3 ? (w.size - 3) / 3 : 0, `${w.size} border widths: ${[...w].sort((a, b) => a - b).join(', ')}px`, 'document');
    }
  },
  {
    id: 'a11y-focus-visible',
    category: 'accessibility',
    title: 'Focus indicator not removed',
    max: 5,
    why: 'Keyboard users need a visible focus. A rule that removes the outline on :focus without a :focus-visible replacement hides it.',
    fix: 'Style :focus-visible with an outline or ring of at least 2px at 3:1 contrast.',
    sources: 'WCAG 2.2 SC 2.4.7 Focus Visible (AA); Primer focus ring; Radix (step 8 focus rings); GOV.UK focus state',
    run: (c) => {
      const s = sheetScan(c.doc);
      const style = s.rules.filter((r): r is CSSStyleRule => r.constructor.name === 'CSSStyleRule' || 'selectorText' in r);
      const hasVisible = style.some((r) => /:focus-visible|:focus-within/.test(r.selectorText ?? '') && (r.style.outlineStyle !== 'none' && (r.style.outline !== '' || r.style.boxShadow !== '' || r.style.outlineWidth !== '')));
      const removed = style.find((r) => /(^|[\s,>*])(:focus|\*:focus|a:focus|button:focus|input:focus)(?![-\w])/.test(r.selectorText ?? '') && /^(none|0|0px)\b/.test(r.style.outline || r.style.outlineStyle || '') && !r.style.boxShadow);
      if (!s.readable && !removed) {
        return OK;
      }
      return pass(removed && !hasVisible ? 1 : 0, removed ? `${removed.selectorText} { outline: none } with no :focus-visible replacement` : '', removed?.selectorText ?? 'stylesheet');
    }
  },
  {
    id: 'a11y-control-height',
    category: 'accessibility',
    title: 'Primary controls at least 40px tall',
    max: 2,
    why: 'Touch targets: Apple 44pt, Material 48dp; desktop systems default to 40px (Carbon, Atlassian).',
    fix: 'Give buttons and inputs a minimum height of 40px (44px on touch).',
    sources: 'Apple HIG (44×44pt); Material 3 accessibility (48dp); Carbon default size 40px; WCAG 2.2 SC 2.5.8 (24px floor)',
    run: (c) => {
      const ctrls = buttons(c.nodes).filter((n) => !inChrome(n));
      if (ctrls.length < 2) {
        return OK;
      }
      const small = ctrls.filter((n) => n.rect.height < 40);
      const share = small.length / ctrls.length;
      return pass(share > 0.5 ? share : 0, `${small.length} of ${ctrls.length} buttons under 40px tall (smallest ${Math.round(Math.min(...small.map((n) => n.rect.height)))}px)`, small[0] ? sel(small[0]) : '');
    }
  },
  {
    id: 'a11y-reduced-motion',
    category: 'accessibility',
    title: 'Reduced-motion fallback',
    max: 3,
    why: 'Looping or large animations need a prefers-reduced-motion path.',
    fix: 'Wrap animations in @media (prefers-reduced-motion: no-preference) or disable them under reduce.',
    sources: 'WCAG 2.2 SC 2.3.3 Animation from Interactions (AAA technique C39); Material 3 motion; Apple HIG motion',
    run: (c) => {
      const animated = c.nodes.filter((n) => n.cs.animationName !== 'none' && px(n.cs.animationDuration) > 0 && (n.cs.animationIterationCount === 'infinite' || px(n.cs.animationDuration) > 0.3));
      if (animated.length < 3) {
        return OK;
      }
      const s = sheetScan(c.doc);
      const has = s.rules.some((r) => /prefers-reduced-motion/.test((r as CSSMediaRule).conditionText ?? (r as CSSMediaRule).media?.mediaText ?? ''));
      if (has || !s.readable) {
        return OK;
      }
      return pass(1, `${animated.length} animated elements, no prefers-reduced-motion rule`, sel(animated[0]));
    }
  },
  {
    id: 'a11y-form-labels',
    category: 'accessibility',
    title: 'Visible labels, not placeholders',
    max: 4,
    why: 'Placeholder text disappears on input and is not a label.',
    fix: 'Add a visible <label> for each field.',
    sources: 'WCAG 2.2 SC 3.3.2 Labels or Instructions (A); GOV.UK text input (visible label); Polaris text field; Primer form controls',
    run: (c) => {
      const fields = c.nodes.filter((n) => (n.tag === 'input' && !/hidden|submit|button|checkbox|radio|image|search/.test((n.el as HTMLInputElement).type)) || n.tag === 'textarea');
      const bad = fields.filter((n) => !(n.el.id && c.doc.querySelector(`label[for="${CSS.escape(n.el.id)}"]`)) && !n.el.closest('label') && !n.el.getAttribute('aria-labelledby') && !n.el.getAttribute('aria-label'));
      return pass(fields.length ? bad.length / fields.length : 0, `${bad.length} of ${fields.length} fields rely on a placeholder or have no label`, bad[0] ? sel(bad[0]) : '');
    }
  },
  {
    id: 'a11y-non-text-contrast',
    category: 'accessibility',
    title: 'Form field borders 3:1',
    max: 3,
    why: 'Input boundaries must reach 3:1 against the surface to be perceivable.',
    fix: 'Darken the input border to at least 3:1.',
    sources: 'WCAG 2.2 SC 1.4.11 Non-text Contrast (AA); GOV.UK input border; Primer form control borders',
    run: (c) => {
      const fields = c.nodes.filter((n) => (n.tag === 'input' && !/hidden|submit|button|checkbox|radio|image/.test((n.el as HTMLInputElement).type)) || n.tag === 'textarea' || n.tag === 'select');
      const weak = fields.filter((n) => {
        const under = backdrop(n.el.parentElement);
        const bw = px(n.cs.borderTopWidth);
        const bgc = parseColor(n.cs.backgroundColor);
        if (!under) {
          return false;
        }
        const edge = bw > 0 ? over(parseColor(n.cs.borderTopColor), under) : over(bgc, under);
        return contrast(edge, under) < 3 && (bw > 0 || bgc.a > 0);
      });
      return pass(fields.length ? weak.length / fields.length : 0, `${weak.length} of ${fields.length} fields with a boundary under 3:1`, weak[0] ? sel(weak[0]) : '');
    }
  },
  {
    id: 'a11y-main-landmark',
    category: 'accessibility',
    title: 'A main landmark',
    max: 2,
    why: 'Screen-reader users jump to <main>; GOV.UK pairs it with a skip link.',
    fix: 'Wrap the primary content in <main>.',
    sources: 'WCAG 2.2 SC 1.3.1 Info and Relationships; WCAG SC 2.4.1 Bypass Blocks; GOV.UK skip link',
    run: (c) => pass(c.doc.querySelector('main, [role="main"]') ? 0 : 1, 'no <main> or role="main"', 'document')
  },
  {
    id: 'a11y-link-text',
    category: 'accessibility',
    title: 'Descriptive link text',
    max: 2,
    why: '"Click here" and "read more" give no context out of the page.',
    fix: 'Name the destination in the link text.',
    sources: 'WCAG 2.2 SC 2.4.4 Link Purpose (A); GOV.UK links; Polaris link guidance',
    run: (c) => {
      const bad = c.nodes.filter((n) => n.tag === 'a' && /^(click here|here|read more|learn more|more|link)$/i.test((n.el.textContent ?? '').trim()) && !n.el.getAttribute('aria-label') && !n.el.getAttribute('aria-labelledby'));
      return pass(bad.length >= 3 ? Math.min(1, bad.length / 8) : 0, `${bad.length} links with generic text: "${(bad[0]?.el.textContent ?? '').trim()}"`, bad[0] ? sel(bad[0]) : '');
    }
  },
  {
    id: 'a11y-zoom',
    category: 'accessibility',
    title: 'Pinch zoom not disabled',
    max: 3,
    why: 'Disabling zoom blocks low-vision users from resizing text.',
    fix: 'Remove user-scalable=no and maximum-scale=1 from the viewport meta.',
    sources: 'WCAG 2.2 SC 1.4.4 Resize Text (AA); WCAG SC 1.4.10 Reflow; Apple HIG accessibility (Dynamic Type)',
    run: (c) => {
      const v = c.doc.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
      const blocked = /user-scalable\s*=\s*(no|0)/i.test(v) || /maximum-scale\s*=\s*1(\.0)?(?![\d])/i.test(v);
      return pass(blocked ? 1 : 0, `viewport meta: ${v}`, 'meta[name=viewport]');
    }
  },
  {
    id: 'a11y-link-colour-only',
    category: 'accessibility',
    title: 'Inline links not distinguished by colour alone',
    max: 3,
    why: 'Links inside text need an underline or 3:1 contrast against the surrounding text.',
    fix: 'Underline inline links or darken them 3:1 against body text.',
    sources: 'WCAG 2.2 SC 1.4.1 Use of Colour (A); GOV.UK links (underlined); Primer link styles',
    run: (c) => {
      const inline = c.nodes.filter((n) => n.tag === 'a' && n.el.hasAttribute('href') && n.cs.display === 'inline' && n.el.closest('p, li') && n.textChars > 0);
      const bad = inline.filter((n) => {
        const parent = n.el.parentElement ? c.byEl.get(n.el.parentElement) : undefined;
        if (!parent || n.cs.textDecorationLine.includes('underline') || weightOf(n) - weightOf(parent) >= 200) {
          return false;
        }
        const a = over(parseColor(n.cs.color), parseColor(parent.cs.color).a ? parseColor(parent.cs.color) : { r: 255, g: 255, b: 255, a: 1 });
        return contrast(a, parseColor(parent.cs.color)) < 3;
      });
      return pass(inline.length >= 3 ? bad.length / inline.length : 0, `${bad.length} of ${inline.length} inline links differ from text by colour only under 3:1`, bad[0] ? sel(bad[0]) : '');
    }
  },
  {
    id: 'craft-image-resolution',
    category: 'craft',
    title: 'Images not upscaled',
    max: 4,
    why: 'An image shown larger than its natural pixel size looks soft; supply at least 1× (2× on retina).',
    fix: 'Export images at the rendered width or larger, or use srcset.',
    sources: 'Apple HIG images (@2x/@3x assets); Material 3 imagery; Refactoring UI (images at native size)',
    run: (c) => {
      const imgs = Array.from(c.doc.querySelectorAll('img')).filter((i) => i.complete && i.naturalWidth > 8 && i.getBoundingClientRect().width >= 160 && !/\.svg(\?|$)/i.test(i.currentSrc));
      const soft = imgs.filter((i) => i.naturalWidth < i.getBoundingClientRect().width * 0.9);
      return pass(imgs.length ? (soft.length / imgs.length > 0.15 ? soft.length / imgs.length : 0) : 0, soft[0] ? `${soft.length} of ${imgs.length} images stretched; ${soft[0].naturalWidth}px file shown at ${Math.round(soft[0].getBoundingClientRect().width)}px` : '', soft[0] ? selectorOf(soft[0]) : '');
    }
  },
  {
    id: 'craft-image-distortion',
    category: 'craft',
    title: 'Images keep their aspect ratio',
    max: 4,
    why: 'A rendered image whose ratio differs from the file by over 5% (without object-fit) is squashed.',
    fix: 'Use object-fit: cover or remove the fixed width and height pair.',
    sources: 'Apple HIG images (preserve aspect ratio); Material 3 imagery; Polaris thumbnail',
    run: (c) => {
      const imgs = Array.from(c.doc.querySelectorAll('img')).filter((i) => i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width >= 64 && getComputedStyle(i).objectFit === 'fill');
      const bad = imgs.filter((i) => {
        const r = i.getBoundingClientRect();
        return Math.abs(r.width / r.height / (i.naturalWidth / i.naturalHeight) - 1) > 0.05;
      });
      return pass(imgs.length ? (bad.length / imgs.length > 0.1 ? Math.min(1, (bad.length / imgs.length) * 2) : 0) : 0, bad[0] ? `${bad.length} of ${imgs.length} images distorted: file ${bad[0].naturalWidth}×${bad[0].naturalHeight}, shown ${Math.round(bad[0].getBoundingClientRect().width)}×${Math.round(bad[0].getBoundingClientRect().height)}` : '', bad[0] ? selectorOf(bad[0]) : '');
    }
  },
  {
    id: 'clutter-nav-items',
    category: 'clutter',
    title: 'Primary navigation of seven items or fewer',
    max: 4,
    why: 'Top-level navigation beyond seven items overloads scanning; Apple tab bars hold five, GOV.UK keeps header links few.',
    fix: 'Group the extra links under menus.',
    sources: 'Apple HIG tab bars (5 max on iPhone); GOV.UK service navigation; Material 3 navigation bar (3–5 destinations)',
    run: (c) => {
      const nav = c.nodes.find((n) => n.tag === 'nav' || n.el.getAttribute('role') === 'navigation');
      if (!nav) {
        return OK;
      }
      const links = Array.from(nav.el.querySelectorAll(':scope > ul > li > a, :scope > a, :scope > div > a, :scope > ul > li > button')).filter((a) => a.getBoundingClientRect().width > 0 && (a.textContent ?? '').trim());
      return pass(links.length > 7 ? Math.min(1, (links.length - 7) / 8) : 0, `${links.length} top-level navigation items`, sel(nav));
    }
  },
  {
    id: 'clutter-fold-buttons',
    category: 'clutter',
    title: 'Eight or fewer buttons in the first view',
    max: 3,
    why: 'Many actions in one screen compete; Polaris limits a page to one primary and a few secondary actions.',
    fix: 'Remove or merge actions in the first view.',
    sources: 'Polaris (limit actions); Carbon button usage; Refactoring UI (de-emphasise secondary actions)',
    run: (c) => {
      const b = buttons(c.nodes).filter((n) => n.rect.top < c.viewportH && n.rect.bottom > 0 && !inChrome(n));
      return pass(b.length > 8 ? Math.min(1, (b.length - 8) / 10) : 0, `${b.length} buttons in the first view`, b[6] ? sel(b[6]) : '');
    }
  },
  {
    id: 'clutter-fold-words',
    category: 'clutter',
    title: 'Under 200 words in the first view',
    max: 4,
    why: 'A first screen with a wall of text has no focal point.',
    fix: 'Cut the first view to a headline, one sentence and an action.',
    sources: 'Refactoring UI (give elements room); GOV.UK (plain, brief content); Apple HIG (focus on essentials)',
    run: (c) => {
      const t = c.nodes.filter((n) => n.textChars > 0 && n.rect.top < c.viewportH && n.rect.bottom > 0).reduce((s, n) => s + (n.el.childNodes.length ? Array.from(n.el.childNodes).filter((x) => x.nodeType === 3).map((x) => x.textContent ?? '').join(' ').trim().split(/\s+/).filter(Boolean).length : 0), 0);
      return pass(t > 200 ? Math.min(1, (t - 200) / 300) : 0, `${t} words in the first ${c.viewportH}px`, 'first viewport');
    }
  },
  {
    id: 'clutter-overlay',
    category: 'clutter',
    title: 'No overlay covering over a quarter of the screen',
    max: 4,
    why: 'Fixed banners, modals and cookie walls hide the content they sit over.',
    fix: 'Shrink the fixed layer or dismiss it by default.',
    sources: 'Apple HIG (modality sparingly); Material 3 dialogs; GOV.UK cookie banner pattern',
    run: (c) => {
      const fixed = c.nodes.filter((n) => n.cs.position === 'fixed' && n.rect.width * n.rect.height > c.viewport * c.viewportH * 0.25 && parseColor(n.cs.backgroundColor).a > 0.2);
      return pass(fixed.length ? 1 : 0, fixed[0] ? `fixed layer ${Math.round(fixed[0].rect.width)}×${Math.round(fixed[0].rect.height)}px covers ${Math.round((fixed[0].rect.width * fixed[0].rect.height) / (c.viewport * c.viewportH) * 100)}% of the screen` : '', fixed[0] ? sel(fixed[0]) : '');
    }
  }
];

const extraDefs: RuleDef[] = [];
export const registerRules = (defs: readonly RuleDef[]): void => {
  extraDefs.push(...defs.filter((d) => !extraDefs.some((e) => e.id === d.id)));
};
export const allDefs = (): readonly RuleDef[] => [...CORE_DEFS, ...extraDefs];

export type RuleStats = { readonly total: number; readonly failed: number };

export function runRules(category: CategoryId, c: Ctx): { check: Check; stats: RuleStats } {
  const defs = allDefs().filter((d) => d.category === category);
  const findings: Finding[] = [];
  let penalty = 0;
  let failed = 0;

  for (const d of defs) {
    let out: Outcome = null;
    try {
      out = d.run(c);
    } catch {
      out = null;
    }

    if (!out) {
      continue;
    }

    failed += 1;
    const p = d.max * out.frac;
    penalty += p;
    findings.push({ title: d.title, selector: out.selector, value: out.value, why: `${d.why} (${d.sources})`, fix: d.fix, penalty: p });
  }

  const capped = Math.min(CATEGORY_CAP, penalty);
  const scale = penalty > 0 ? capped / penalty : 1;
  const sorted = findings.map((f) => ({ ...f, penalty: f.penalty * scale })).sort((a, b) => b.penalty - a.penalty).slice(0, MAX_FINDINGS);

  return { check: { penalty: capped, note: `${failed} of ${defs.length} extra rules failed`, findings: sorted }, stats: { total: defs.length, failed } };
}

export const rulesIn = (category: CategoryId): number => allDefs().filter((d) => d.category === category).length;

export type { Category };

export type SlopHit = { readonly id: string; readonly title: string; readonly weight: number; readonly selector: string; readonly value: string; readonly why: string; readonly fix: string };

export const SLOP_EXTRA_COUNT = 3;
const TAILWIND_SHADOW = /0px 10px 15px -3px|0px 20px 25px -5px|0px 4px 6px -1px|0px 25px 50px -12px/;
const CHIP_MIN = 36;
const CHIP_MAX = 60;

export function slopExtras(c: Ctx): SlopHit[] {
  const hits: SlopHit[] = [];

  const chips = c.nodes.filter((n) => n.rect.width >= CHIP_MIN && n.rect.width <= CHIP_MAX && Math.abs(n.rect.width - n.rect.height) <= 2 && px(n.cs.borderTopLeftRadius) >= 8 && parseColor(n.cs.backgroundColor).a > 0.04 && !!n.el.querySelector(':scope > svg, :scope > i, :scope > img'));
  if (chips.length >= 3) {
    hits.push({ id: 'icon-chips', title: 'icon in a tinted rounded square', weight: 5, selector: sel(chips[0]), value: `${chips.length} icon chips of ${Math.round(chips[0].rect.width)}px, radius ${Math.round(px(chips[0].cs.borderTopLeftRadius))}px`, why: 'The tinted rounded square around a line icon is the default feature-card chip of every UI kit and template.', fix: 'Draw one specific illustration or drop the chip.' });
  }

  const sig = new Map<string, Node[]>();
  c.nodes.filter((n) => n.rect.width > 200 && n.rect.height > 100 && px(n.cs.borderTopLeftRadius) >= 12 && px(n.cs.borderTopLeftRadius) <= 24 && px(n.cs.borderTopWidth) > 0).forEach((n) => {
    const k = `${Math.round(px(n.cs.borderTopLeftRadius))}|${n.cs.boxShadow}|${n.cs.borderTopColor}|${n.cs.backgroundColor}`;
    sig.set(k, [...(sig.get(k) ?? []), n]);
  });
  const uniform = [...sig.values()].sort((a, b) => b.length - a.length)[0];
  if (uniform && uniform.length >= 6) {
    hits.push({ id: 'card-stamp', title: 'one stamped card style repeated', weight: 4, selector: sel(uniform[0]), value: `${uniform.length} cards with the same radius, border, fill and shadow`, why: 'Every block in an identical bordered card gives no hierarchy between content.', fix: 'Let only the content that needs a container have one.' });
  }

  const tw = c.nodes.filter((n) => TAILWIND_SHADOW.test(n.cs.boxShadow));
  if (tw.length >= 4) {
    hits.push({ id: 'default-shadow', title: 'Tailwind default shadows', weight: 3, selector: sel(tw[0]), value: `${tw.length} elements with ${tw[0].cs.boxShadow.slice(0, 60)}`, why: 'shadow-lg and shadow-xl at their defaults are the untouched utility values.', fix: 'Define your own elevation tokens.' });
  }

  return hits;
}
