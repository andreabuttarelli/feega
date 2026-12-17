import { luminance, parseColor, type Node } from './scan';

export type Kind = 'hero' | 'logos' | 'features' | 'product' | 'testimonials' | 'pricing' | 'faq' | 'cta' | 'footer' | 'other';
export type Tone = 'dark' | 'light' | 'colour';

export type Section = {
  readonly el: Element;
  readonly node: Node;
  readonly kind: Kind;
  readonly tone: Tone;
  readonly media: number;
  readonly cols: number;
  readonly iconGrid: boolean;
  readonly text: string;
  readonly words: number;
  readonly bleed: boolean;
};

const MIN_SECTION_H = 120;
const MIN_SECTION_W = 0.6;
const MAX_DEPTH = 4;
const MIN_SECTIONS = 3;
const ICON_MAX = 72;
const LOGO_MAX_W = 220;
const LOGO_MAX_H = 90;
const LOGO_MIN = 4;
const MEDIA_TAGS = new Set(['img', 'video', 'canvas', 'picture', 'svg', 'iframe']);
const PRICE = /[$€£]\s?\d{1,4}/g;
const PRICE_WORDS = /(\/\s?mo|per month|monthly|\/\s?yr|per year|annual|free plan|\bfree\b|\bplan\b)/i;
const FAQ_WORDS = /frequently asked|\bfaq\b/i;
const TESTIMONIAL_WORDS = /testimonial|what (our )?(customers|people|users|founders|teams) (say|are saying)|customer stor|loved by|wall of love/i;
const TRUST_WORDS = /\b(trusted by|used by|loved by|as seen (on|in)|teams at|powering)\b/i;

const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);

function candidateChildren(root: Element, byEl: ReadonlyMap<Element, Node>, viewport: number, depth: number): Element[] {
  const kids = Array.from(root.children).filter((c) => byEl.has(c) && (byEl.get(c) as Node).rect.height >= 1);
  const big = kids.filter((c) => (byEl.get(c) as Node).rect.height >= MIN_SECTION_H && (byEl.get(c) as Node).rect.width >= viewport * MIN_SECTION_W);
  if (big.length >= MIN_SECTIONS || depth >= MAX_DEPTH) {
    return big;
  }

  const tallest = [...kids].sort((a, b) => (byEl.get(b) as Node).rect.height - (byEl.get(a) as Node).rect.height)[0];
  return tallest ? candidateChildren(tallest, byEl, viewport, depth + 1) : big;
}

function toneOf(el: Element): Tone {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const bg = parseColor(getComputedStyle(n).backgroundColor);
    if (bg.a >= 0.5) {
      const lum = luminance(bg);
      const chroma = Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b);
      return chroma > 90 && lum < 0.6 && lum > 0.08 ? 'colour' : lum < 0.2 ? 'dark' : 'light';
    }
  }
  return 'light';
}

function mediaShare(el: Element, byEl: ReadonlyMap<Element, Node>, area: number): number {
  let sum = 0;
  for (const d of Array.from(el.querySelectorAll('img, video, canvas, picture, svg, iframe'))) {
    const n = byEl.get(d);
    if (n && n.rect.width >= 48 && n.rect.height >= 48 && !(d.parentElement?.tagName === 'PICTURE')) {
      sum += n.rect.width * n.rect.height;
    }
  }
  return area ? Math.min(1, sum / area) : 0;
}

function columnsOf(el: Element, byEl: ReadonlyMap<Element, Node>): { cols: number; iconGrid: boolean } {
  let best = 0;
  let icon = false;

  for (const box of [el, ...Array.from(el.querySelectorAll('*')).slice(0, 400)]) {
    const n = byEl.get(box);
    if (!n || !/flex|grid/.test(n.cs.display)) {
      continue;
    }

    const kids = Array.from(box.children).map((c) => byEl.get(c)).filter((k): k is Node => !!k && k.rect.width >= 80 && k.rect.height >= 40);
    const row = kids.filter((k) => Math.abs(k.rect.top - kids[0]?.rect.top) < 12);
    if (row.length > best && row.length <= 6 && row.length >= 2) {
      best = row.length;
      icon = row.every((k) => Array.from(k.el.querySelectorAll('svg, img, i')).some((m) => { const r = m.getBoundingClientRect(); return r.width > 0 && r.width <= ICON_MAX && r.height <= ICON_MAX; }) && !!k.el.querySelector('h2, h3, h4, h5, strong, b, [class*="title"]'));
    }
  }
  return { cols: best, iconGrid: icon };
}

function classify(el: Element, text: string, media: number, cols: number, index: number, total: number, byEl: ReadonlyMap<Element, Node>, first: boolean): Kind {
  const lower = text.slice(0, 1200);
  if (el.tagName === 'FOOTER' || el.getAttribute('role') === 'contentinfo' || !!el.querySelector(':scope > footer')) {
    return 'footer';
  }
  if (el.querySelector('h1') || (first && index === 0 && media >= 0.2)) {
    return 'hero';
  }
  if ((text.match(PRICE) ?? []).length >= 2 && PRICE_WORDS.test(text)) {
    return 'pricing';
  }
  if (FAQ_WORDS.test(lower) || el.querySelectorAll('details').length >= 3 || (Array.from(el.querySelectorAll('h2, h3, h4, summary, button')).filter((h) => /\?\s*$/.test((h.textContent ?? '').trim())).length >= 3)) {
    return 'faq';
  }
  if (el.querySelector('blockquote') || TESTIMONIAL_WORDS.test(lower) || el.querySelector('[class*="testimonial" i], [class*="review" i]')) {
    return 'testimonials';
  }

  const smallLogos = Array.from(el.querySelectorAll('img, svg')).filter((m) => { const r = m.getBoundingClientRect(); return r.width >= 24 && r.width <= LOGO_MAX_W && r.height <= LOGO_MAX_H; });
  if ((smallLogos.length >= LOGO_MIN && wordsOf(text).length < 45) || (TRUST_WORDS.test(lower) && smallLogos.length >= 3)) {
    return 'logos';
  }

  const words = wordsOf(text).length;
  const hasButton = !!el.querySelector('button, a[class*="btn" i], a[class*="button" i], a[role="button"], input[type="submit"]');
  if (words <= 45 && hasButton && !!el.querySelector('h1, h2, h3, p') && media < 0.3 && cols <= 2 && index >= total * 0.5) {
    return 'cta';
  }
  if (cols >= 3 || el.querySelectorAll('h3, h4').length >= 3) {
    return 'features';
  }
  if (media >= 0.25) {
    return 'product';
  }
  return 'other';
}

export function sectionsOf(doc: Document, byEl: ReadonlyMap<Element, Node>, viewport: number): Section[] {
  const root = doc.querySelector('main') ?? doc.body;
  const found = candidateChildren(root, byEl, viewport, 0);
  const footer = doc.querySelector('footer');
  const list = footer && byEl.has(footer) && !found.some((f) => f === footer || f.contains(footer) || footer.contains(f)) ? [...found, footer] : found;

  return list.map((el, i) => {
    const node = byEl.get(el) as Node;
    const text = ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const area = node.rect.width * node.rect.height;
    const media = mediaShare(el, byEl, area);
    const { cols, iconGrid } = columnsOf(el, byEl);
    const kind = classify(el, text, media, cols, i, list.length, byEl, true);
    const bleed = node.rect.width >= viewport * 0.98 && (parseColor(node.cs.backgroundColor).a > 0.3 || node.cs.backgroundImage !== 'none');

    return { el, node, kind, tone: toneOf(el), media, cols, iconGrid: iconGrid && kind === 'features', text, words: wordsOf(text).length, bleed };
  });
}
