export type Rgba = { r: number; g: number; b: number; a: number };

export type Node = {
  readonly el: Element;
  readonly cs: CSSStyleDeclaration;
  readonly rect: DOMRect;
  readonly tag: string;
  readonly textChars: number;
  readonly fs: number;
};

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'META', 'LINK', 'TITLE']);
const MAX_NODES = 6000;
const MIN_OPACITY = 0.05;
const SCAN_BUDGET_MS = 20000;

export const px = (value: string): number => {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
};

const ownTextChars = (el: Element): number => {
  let chars = 0;
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node_TEXT) {
      chars += (child.textContent ?? '').trim().length;
    }
  }
  return chars;
};

const Node_TEXT = 3;

export function scan(doc: Document): Node[] {
  const out: Node[] = [];
  const all = doc.body.querySelectorAll('*');
  const deadline = performance.now() + SCAN_BUDGET_MS;

  for (const el of Array.from(all)) {
    if (out.length >= MAX_NODES || performance.now() > deadline) {
      break;
    }

    if (SKIP.has(el.tagName) || el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg') {
      continue;
    }

    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < MIN_OPACITY) {
      continue;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1 || rect.right < 0) {
      continue;
    }

    out.push({ el, cs, rect, tag: el.tagName.toLowerCase(), textChars: ownTextChars(el), fs: px(cs.fontSize) });
  }

  return out;
}

export function selectorOf(el: Element): string {
  const part = (node: Element): string => {
    const tag = node.tagName.toLowerCase();
    if (node.id && node.id.length < 24 && !/\d{3,}/.test(node.id)) {
      return `${tag}#${node.id}`;
    }

    const classes = (node.getAttribute('class') ?? '').split(/\s+/).filter((c) => c && c.length < 28 && !/\d{3,}/.test(c)).slice(0, 2);
    return classes.length ? `${tag}.${classes.join('.')}` : tag;
  };

  const own = part(el);
  const parent = el.parentElement;
  const text = parent && parent !== el.ownerDocument.body ? `${part(parent)} > ${own}` : own;

  return text.length > 64 ? `${text.slice(0, 63)}…` : text;
}

let probe: CanvasRenderingContext2D | null = null;
const cache = new Map<string, Rgba>();

export function parseColor(value: string): Rgba {
  const hit = cache.get(value);
  if (hit) {
    return hit;
  }

  const m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.%]+))?\s*\)$/.exec(value);
  let out: Rgba;

  if (m) {
    const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    out = { r: +m[1], g: +m[2], b: +m[3], a: alpha };
  } else {
    probe ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    out = { r: 0, g: 0, b: 0, a: 0 };

    if (probe) {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = '#000';
      probe.fillStyle = value;
      probe.fillRect(0, 0, 1, 1);
      const d = probe.getImageData(0, 0, 1, 1).data;
      out = { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    }
  }

  cache.set(value, out);
  return out;
}

export const over = (top: Rgba, under: Rgba): Rgba => {
  const a = top.a + under.a * (1 - top.a);
  if (a === 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const mix = (t: number, u: number) => (t * top.a + u * under.a * (1 - top.a)) / a;
  return { r: mix(top.r, under.r), g: mix(top.g, under.g), b: mix(top.b, under.b), a };
};

const channel = (v: number) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export const luminance = (c: Rgba): number => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);

export const contrast = (a: Rgba, b: Rgba): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const OPAQUE = 0.99;

const MEDIA_TAGS = new Set(['IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'IFRAME', 'svg']);
const PALE = 0.8;
const PALE_BACKDROP = 0.7;

function paintedStack(el: Element): Element[] | null {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) {
    return null;
  }

  const stack = el.ownerDocument.elementsFromPoint(x, y);
  const start = stack.indexOf(el);
  return start < 0 ? null : stack.slice(start);
}

function layersFrom(chain: readonly Element[], el: Element): Rgba[] | null {
  const layers: Rgba[] = [];

  for (const node of chain) {
    const cs = getComputedStyle(node);
    const bg = parseColor(cs.backgroundColor);
    const ancestor = node === el || node.contains(el);

    if (!ancestor && MEDIA_TAGS.has(node.tagName)) {
      return null;
    }

    if (cs.backgroundImage !== 'none' && bg.a < OPAQUE) {
      return null;
    }

    if (bg.a > 0) {
      layers.push(bg);
    }

    if (bg.a >= OPAQUE) {
      return layers;
    }
  }

  return layers;
}

export function backdrop(el: Element | null): Rgba | null {
  if (!el) {
    return WHITE;
  }

  const stack = paintedStack(el);
  const chain = stack ?? (() => {
    const up: Element[] = [];
    for (let node: Element | null = el; node; node = node.parentElement) {
      up.push(node);
    }
    return up;
  })();
  const layers = layersFrom(chain, el);
  if (!layers) {
    return null;
  }

  const base = layers.reduceRight((under, layer) => over(layer, under), WHITE);
  const whiteOnWhite = luminance(parseColor(getComputedStyle(el).color)) > PALE && luminance(base) > PALE_BACKDROP;

  return whiteOnWhite ? null : base;
}

export const hex = (c: Rgba): string => `#${[c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

export const chroma = (c: Rgba): number => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
