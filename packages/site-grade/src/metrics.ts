import { chroma, parseColor, px, type Node } from './scan';
import { deliberateDesign } from './deliberate';
import { distinctiveShare, treatedShare, type Treated } from './typeTreatment';

export type Metrics = {
  readonly pageH: number;
  readonly itemsPerFold: number;
  readonly imageCover: number;
  readonly contentCover: number;
  readonly loudShare: number;
  readonly hueBuckets: number;
  readonly tinyTextShare: number;
  readonly bodyPx: number;
  readonly scaleRatio: number;
  readonly defaultSerifShare: number;
  readonly customFontShare: number;
  readonly legacyTags: number;
  readonly gifs: number;
  readonly nestedTables: number;
  readonly tiledBackground: number;
  readonly defaultLinkShare: number;
  readonly flushShare: number;
  readonly containerWidth: number;
  readonly gutterShare: number;
  readonly radiusDominance: number;
  readonly textOverImage: number;
  readonly alignLines: number;
  readonly distinctBoxes: number;
  readonly distinctFontShare: number;
  readonly treatedHeadingShare: number;
  readonly displaySamples: readonly Treated[];
  readonly deliberate: boolean;
  readonly deliberateSignals: readonly string[];
};

const CELL = 24;
const REGION_FOLDS = 3;
const MAX_TEXT_NODES = 2500;
const WEB_SAFE = /^(arial|helvetica|helvetica neue|verdana|tahoma|times|times new roman|georgia|courier|courier new|trebuchet ms|comic sans ms|comic sans|impact|lucida.*|palatino.*|garamond|sans-serif|serif|monospace|cursive|fantasy|system-ui|-apple-system|blinkmacsystemfont|segoe ui|ui-sans-serif|ui-serif|ui-monospace|arial black|geneva|book antiqua|bookman.*|century.*|ms .*|optima)$/;
const DEFAULT_SERIF = /^(times|times new roman|serif)$/;
const DEFAULT_LINKS = new Set(['rgb(0, 0, 238)', 'rgb(85, 26, 139)', 'rgb(0, 0, 255)', 'rgb(238, 0, 0)']);
const LEGACY = 'marquee,blink,center,font,[bgcolor],[background],big,frameset,frame';
const MEDIA = new Set(['img', 'video', 'canvas', 'picture', 'iframe', 'embed', 'object']);
const MEDIA_MIN = 24;
const LOUD_SAT = 0.7;
const HUE_BUCKETS = 12;
const HUE_MIN_SHARE = 0.06;
const MIN_CHROMA = 50;

const firstFamily = (cs: CSSStyleDeclaration) => cs.fontFamily.split(',')[0].trim().replace(/^['"]|['"]$/g, '').toLowerCase();

function hsl(r: number, g: number, b: number) {
  const mx = Math.max(r, g, b) / 255;
  const mn = Math.min(r, g, b) / 255;
  const l = (mx + mn) / 2;
  const d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;

  if (d !== 0) {
    const rr = r / 255;
    const gg = g / 255;
    const bb = b / 255;
    h = mx === rr ? ((gg - bb) / d) % 6 : mx === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
    h = (h * 60 + 360) % 360;
  }

  return { h, s, l };
}

const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);

type Rect = { l: number; t: number; r: number; b: number };

function textRects(el: Element): Rect[] {
  const out: Rect[] = [];

  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType !== 3 || !(child.textContent ?? '').trim()) {
      continue;
    }

    const range = document.createRange();
    range.selectNodeContents(child);
    for (const r of Array.from(range.getClientRects())) {
      if (r.width > 1 && r.height > 1) {
        out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
      }
    }
  }

  return out;
}

export function collectMetrics(nodes: readonly Node[], doc: Document, viewport: number, viewportH: number): Metrics {
  const pageH = Math.max(doc.documentElement.scrollHeight, viewportH);
  const regionH = Math.min(pageH, viewportH * REGION_FOLDS);
  const cols = Math.ceil(viewport / CELL);
  const rows = Math.ceil(regionH / CELL);
  const cells = cols * rows;
  const content = new Uint8Array(cells);
  const image = new Uint8Array(cells);
  const bg = new Int32Array(cells).fill(0xffffff);

  const mark = (grid: Uint8Array, r: Rect) => {
    const c0 = Math.max(0, Math.floor(r.l / CELL));
    const c1 = Math.min(cols - 1, Math.floor((r.r - 1) / CELL));
    const r0 = Math.max(0, Math.floor(r.t / CELL));
    const r1 = Math.min(rows - 1, Math.floor((r.b - 1) / CELL));
    for (let y = r0; y <= r1; y++) {
      for (let x = c0; x <= c1; x++) {
        grid[y * cols + x] = 1;
      }
    }
  };

  const paint = (r: Rect, rgb: number) => {
    const c0 = Math.max(0, Math.floor(r.l / CELL));
    const c1 = Math.min(cols - 1, Math.floor((r.r - 1) / CELL));
    const r0 = Math.max(0, Math.floor(r.t / CELL));
    const r1 = Math.min(rows - 1, Math.floor((r.b - 1) / CELL));
    for (let y = r0; y <= r1; y++) {
      for (let x = c0; x <= c1; x++) {
        bg[y * cols + x] = rgb;
      }
    }
  };

  const canvasBg = (() => {
    for (const el of [doc.body, doc.documentElement]) {
      const c = parseColor(getComputedStyle(el).backgroundColor);
      if (c.a > 0.5) {
        return (Math.round(c.r) << 16) | (Math.round(c.g) << 8) | Math.round(c.b);
      }
    }
    return 0xffffff;
  })();
  bg.fill(canvasBg);

  let foldItems = 0;
  let boxes = 0;
  let textOver = 0;
  let textTotal = 0;
  const hueWeight = new Array<number>(HUE_BUCKETS).fill(0);
  const sizes: number[] = [];
  const left = new Map<number, number>();
  let tiny = 0;
  let textChars = 0;
  let serif = 0;
  let custom = 0;
  let flush = 0;
  let guttered = 0;
  let textBlocks = 0;
  let textNodesSeen = 0;

  for (const n of nodes) {
    const r = n.rect;
    const rect: Rect = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    const inRegion = r.top < regionH && r.bottom > 0;

    if (inRegion && n.cs.position !== 'fixed') {
      const c = parseColor(n.cs.backgroundColor);
      const big = r.width * r.height < viewport * viewportH * 0.9;
      if (c.a > 0.6) {
        paint(rect, (Math.round(c.r) << 16) | (Math.round(c.g) << 8) | Math.round(c.b));
        if (big && r.width > 40 && r.height > 20) {
          boxes += 1;
        }
      }

      const hasImg = n.cs.backgroundImage.includes('url(');
      if ((MEDIA.has(n.tag) && r.width >= MEDIA_MIN && r.height >= MEDIA_MIN) || (hasImg && r.width >= MEDIA_MIN && r.height >= MEDIA_MIN && r.width * r.height < viewport * viewportH * 0.6)) {
        mark(image, rect);
        if (r.top < viewportH) {
          foldItems += 1;
        }
      }
    }

    if (n.textChars > 0 && n.fs > 0) {
      textChars += n.textChars;
      const fam = firstFamily(n.cs);
      if (DEFAULT_SERIF.test(fam)) {
        serif += n.textChars;
      }
      if (!WEB_SAFE.test(fam)) {
        custom += n.textChars;
      }
      if (n.fs < 14) {
        tiny += n.textChars;
      }
      for (let i = 0; i < Math.min(n.textChars, 400); i += 20) {
        sizes.push(n.fs);
      }

      if (textNodesSeen < MAX_TEXT_NODES && inRegion) {
        textNodesSeen += 1;
        const rects = textRects(n.el);
        for (const tr of rects) {
          mark(content, tr);
          if (tr.t < viewportH) {
            foldItems += 1;
          }
        }
        if (n.cs.position !== 'fixed' && n.textChars >= 12) {
          textTotal += 1;
          textBlocks += 1;
          if (r.left < 12) {
            flush += 1;
          } else if (r.left >= 24 && viewport - r.right >= 24) {
            guttered += 1;
          }
          const key = Math.round(r.left / 8) * 8;
          left.set(key, (left.get(key) ?? 0) + 1);
        }

        let anc: Element | null = n.el;
        let over = false;
        while (anc && anc !== doc.body) {
          if (getComputedStyle(anc).backgroundImage.includes('url(')) {
            over = true;
            break;
          }
          anc = anc.parentElement;
        }
        textOver += over ? 1 : 0;
      }

      if (n.cs.color) {
        const c = parseColor(n.cs.color);
        if (c.a > 0.5 && chroma(c) >= MIN_CHROMA) {
          const { h } = hsl(c.r, c.g, c.b);
          hueWeight[Math.floor(h / (360 / HUE_BUCKETS)) % HUE_BUCKETS] += Math.min(n.textChars, 200) / 8;
        }
      }
    }
  }

  let loud = 0;
  let img = 0;
  let cont = 0;

  for (let i = 0; i < cells; i++) {
    img += image[i];
    cont += content[i] | image[i];
    if (image[i]) {
      continue;
    }

    const r = (bg[i] >> 16) & 255;
    const g = (bg[i] >> 8) & 255;
    const b = bg[i] & 255;
    const { h, s, l } = hsl(r, g, b);
    if (s > LOUD_SAT && l > 0.25 && l < 0.75 && chroma({ r, g, b, a: 1 }) > 120) {
      loud += 1;
    }
    if (chroma({ r, g, b, a: 1 }) >= MIN_CHROMA) {
      hueWeight[Math.floor(h / (360 / HUE_BUCKETS)) % HUE_BUCKETS] += 1;
    }
  }

  const hueTotal = hueWeight.reduce((s, v) => s + v, 0);
  const hueBuckets = hueTotal ? hueWeight.filter((w) => w / hueTotal >= HUE_MIN_SHARE).length : 0;
  const bodyPx = median(sizes) || 16;
  const biggest = nodes.filter((n) => n.textChars >= 3 && n.fs > 0 && n.rect.top < viewportH * 2).reduce((m, n) => Math.max(m, n.fs), 0);

  const links = nodes.filter((n) => n.tag === 'a' && n.textChars > 0);
  const defaultLinks = links.filter((n) => DEFAULT_LINKS.has(n.cs.color)).length;

  const radii = new Map<number, number>();
  let radiusTotal = 0;
  for (const n of nodes) {
    const rr = Math.round(px(n.cs.borderTopLeftRadius));
    if (rr > 0 && rr < 100 && n.rect.width > 40 && (parseColor(n.cs.backgroundColor).a > 0.3 || px(n.cs.borderTopWidth) > 0)) {
      radii.set(rr, (radii.get(rr) ?? 0) + 1);
      radiusTotal += 1;
    }
  }

  const widths = nodes.filter((n) => n.cs.maxWidth !== 'none' && px(n.cs.maxWidth) >= 480 && px(n.cs.maxWidth) <= 1700 && n.rect.width >= 480 && Math.abs(n.rect.left - (viewport - n.rect.right)) < 6).map((n) => n.rect.width);
  const tables = Array.from(doc.querySelectorAll('table'));
  const nestedTables = tables.filter((t) => t.querySelector('table')).length + tables.filter((t) => !t.querySelector('th') && t.querySelectorAll('td').length > 0 && t.closest('table') && t.parentElement?.closest('table')).length;
  const gifs = Array.from(doc.querySelectorAll('img')).filter((i) => /\.gif(\?|$)/i.test(i.currentSrc || i.src) && i.getBoundingClientRect().width > 20).length;
  const bodyBg = getComputedStyle(doc.body).backgroundImage;
  const rootBg = getComputedStyle(doc.documentElement).backgroundImage;
  const tiled = [bodyBg, rootBg].some((v) => v.includes('url(')) && ['repeat', 'repeat-x', 'repeat-y'].includes(getComputedStyle(doc.body).backgroundRepeat) ? 1 : 0;

  const treated = treatedShare(nodes);
  const distinctFont = distinctiveShare(nodes, WEB_SAFE);
  const defaultSerifShare = textChars ? serif / textChars : 0;
  const defaultLinkShare = links.length ? defaultLinks / links.length : 0;
  const design = deliberateDesign(nodes, doc, { distinctFontShare: distinctFont, legacyTags: doc.querySelectorAll(LEGACY).length, nestedTables, tiledBackground: tiled, gifs, defaultSerifShare, defaultLinkShare });
  const lines = [...left.values()].sort((a, b) => b - a);
  const lineTotal = lines.reduce((s, v) => s + v, 0) || 1;
  const sharp = lines.filter((v) => v / lineTotal >= 0.04).length;

  return {
    pageH,
    itemsPerFold: foldItems,
    imageCover: img / cells,
    contentCover: cont / cells,
    loudShare: loud / cells,
    hueBuckets,
    tinyTextShare: textChars ? tiny / textChars : 0,
    bodyPx,
    scaleRatio: biggest / bodyPx,
    defaultSerifShare: textChars ? serif / textChars : 0,
    customFontShare: textChars ? custom / textChars : 0,
    legacyTags: doc.querySelectorAll(LEGACY).length,
    gifs,
    nestedTables,
    tiledBackground: tiled,
    defaultLinkShare: links.length ? defaultLinks / links.length : 0,
    flushShare: textBlocks ? flush / textBlocks : 0,
    containerWidth: widths.length ? Math.max(...widths) : 0,
    gutterShare: textBlocks ? guttered / textBlocks : 0,
    radiusDominance: radiusTotal ? Math.max(...radii.values()) / radiusTotal : 0,
    textOverImage: textTotal ? textOver / textTotal : 0,
    alignLines: sharp,
    distinctBoxes: boxes,
    distinctFontShare: distinctFont,
    treatedHeadingShare: treated.share,
    displaySamples: treated.samples,
    deliberate: design.deliberate,
    deliberateSignals: design.signals
  };
}
