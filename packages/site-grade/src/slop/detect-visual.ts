import { colorsIn, isPurple } from './css';
import { ancestors, classesOf, textOf, walk, type El } from './html';
import { BlockKind, type Page } from './page';

const SNIPPET_WIDTH = 80;
const clip = (text: string) => (text.length > SNIPPET_WIDTH ? `${text.slice(0, SNIPPET_WIDTH)}…` : text);
const classOf = (el: El) => `<${el.tag} class="${clip(el.attrs.class ?? '')}">`;
const elements = (page: Page): El[] => [...walk(page.body)];
const withClass = (page: Page, pattern: RegExp): El[] => elements(page).filter((el) => classesOf(el).some((c) => pattern.test(c)));

const TAILWIND_PURPLE = /^(from|via|to)-(indigo|violet|purple|fuchsia)-\d{2,3}$/;

export function purpleGradient(page: Page): string[] {
  const fromCss = page.css.gradients.filter((g) => colorsIn(g).some(isPurple)).map(clip);
  const fromClasses = withClass(page, TAILWIND_PURPLE).filter((el) => classesOf(el).some((c) => /^bg-gradient-|^bg-linear-/.test(c))).map(classOf);

  return [...fromCss, ...fromClasses];
}

const INDIGO_HEX = ['6366f1', '4f46e5', '4338ca', '818cf8', '667eea', '764ba2', '7c3aed', '8b5cf6', 'a855f7'];
const INDIGO_CLASS = /^(bg|text|border|ring|from|to|via|fill|stroke)-indigo-(400|500|600|700)$/;
const INDIGO_CLASS_LIMIT = 2;

export function indigoPrimary(page: Page): string[] {
  const fromCss = page.css.rules.flatMap((rule) =>
    rule.decls.filter((d) => INDIGO_HEX.some((hex) => d.value.toLowerCase().includes(`#${hex}`))).map((d) => clip(`${rule.selector} { ${d.prop}: ${d.value} }`))
  );
  const fromClasses = withClass(page, INDIGO_CLASS).map(classOf);

  return [...fromCss, ...(fromClasses.length >= INDIGO_CLASS_LIMIT ? fromClasses : [])];
}

const LOADER_SELECTOR = /loader|shimmer|skeleton|spinner|loading|thinking/i;

export function gradientText(page: Page): string[] {
  const fromCss = page.css.rules
    .filter((rule) => !LOADER_SELECTOR.test(rule.selector) && rule.decls.some((d) => /background-clip$/.test(d.prop) && /text/.test(d.value)) && rule.decls.some((d) => /gradient\(/.test(d.value)))
    .map((rule) => clip(rule.selector));
  const fromClasses = withClass(page, /^bg-clip-text$/).map(classOf);

  return [...fromCss, ...fromClasses];
}

const GLASS_LIMIT = 10;
const CHROME_SELECTOR = /nav|header|menu|dropdown|cookie|consent|modal|dialog|banner|toolbar|dock|tooltip|popover|overlay|sticky/i;

export function glassmorphism(page: Page): string[] {
  const fromCss = page.css.rules.filter((rule) => rule.decls.some((d) => /backdrop-filter$/.test(d.prop)) && !CHROME_SELECTOR.test(rule.selector)).map((rule) => clip(rule.selector));
  const fromClasses = withClass(page, /^backdrop-blur/).filter((el) => ![el, ...ancestors(el)].some((a) => ['nav', 'header'].includes(a.tag))).map(classOf);
  const all = [...fromCss, ...fromClasses];

  return all.length >= GLASS_LIMIT ? all : [];
}

const BLOB_BLUR_PX = 60;
const BLOB_LIMIT = 2;

const blurPx = (value: string): number => Math.max(0, ...[...value.matchAll(/blur\(\s*(\d*\.?\d+)px/g)].map((m) => parseFloat(m[1])));

export function glowBlobs(page: Page): string[] {
  const fromCss = page.css.rules.filter((rule) => rule.decls.some((d) => d.prop === 'filter' && blurPx(d.value) >= BLOB_BLUR_PX)).map((rule) => clip(rule.selector));
  const fromClasses = withClass(page, /^blur-(2xl|3xl)$/).map(classOf);
  const all = [...fromCss, ...fromClasses];

  return all.length >= BLOB_LIMIT ? all : [];
}

const CENTRE_CLASS = /^(text-center|text-align-center|center|centered|centred)$/;
const CENTRE_MIN_BLOCKS = 6;
const CENTRE_SHARE = 0.8;

const centredClassNames = (page: Page): Set<string> =>
  new Set(page.css.centredSelectors.flatMap((selector) => [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1])));

export function centredEverything(page: Page): string[] {
  const centredByRule = centredClassNames(page);
  const isCentred = (el: El): boolean =>
    [el, ...ancestors(el)].some((up) => classesOf(up).some((c) => CENTRE_CLASS.test(c) || centredByRule.has(c)) || /text-align:\s*center/i.test(up.attrs.style ?? ''));

  const text = page.blocks.filter((b) => b.kind === BlockKind.Heading || b.kind === BlockKind.Text);
  if (text.length < CENTRE_MIN_BLOCKS) {
    return [];
  }

  const centred = text.filter((b) => isCentred(b.el));

  return centred.length / text.length >= CENTRE_SHARE ? [`${centred.length} of ${text.length} text blocks are centred`] : [];
}

const CARD_NAME = /^(card|[\w]+-card)$/;
const RADIUS_CLASS = /^rounded-(lg|xl|2xl|3xl)$/;
const SURFACE_CLASS = /^(shadow(-\w+)?|border(-\d+)?)$/;

const isCard = (el: El): boolean => {
  const classes = classesOf(el);

  return classes.some((c) => CARD_NAME.test(c)) || (classes.some((c) => RADIUS_CLASS.test(c)) && classes.some((c) => SURFACE_CLASS.test(c)));
};

export function nestedCards(page: Page): string[] {
  return elements(page)
    .filter((el) => isCard(el) && ancestors(el).some(isCard))
    .map(classOf);
}

const ICON_TAGS = new Set(['svg', 'img', 'i']);
const TITLE_TAGS = new Set(['h2', 'h3', 'h4', 'h5', 'strong', 'b']);
const GRID_MIN = 3;
const FEATURE_MAX_TEXT = 240;
const ICON_DEPTH = 2;

const hasAtDepth = (el: El, tags: Set<string>, depth: number): boolean =>
  el.children.some((child) => typeof child !== 'string' && (tags.has(child.tag) || (depth > 1 && hasAtDepth(child, tags, depth - 1))));

const isIconFeature = (el: El): boolean =>
  hasAtDepth(el, ICON_TAGS, ICON_DEPTH) && hasAtDepth(el, TITLE_TAGS, ICON_DEPTH) && textOf(el).length > 0 && textOf(el).length <= FEATURE_MAX_TEXT;

export function iconFeatureGrid(page: Page): string[] {
  return elements(page)
    .filter((el) => {
      const kids = el.children.filter((c): c is El => typeof c !== 'string');
      return kids.length >= GRID_MIN && kids.length % GRID_MIN === 0 && kids.every(isIconFeature);
    })
    .map((el) => `${el.children.length} icon, title and blurb columns in ${classOf(el)}`);
}

const TRUST_LINE = /\b(trusted by|used by|loved by|as seen (on|in)|our customers|backed by|teams at)\b/i;
const PLACEHOLDER_BRAND = /^(acme|globex|initech|hooli|umbrella|stark industries|wayne enterprises|cyberdyne|soylent|wonka|dunder mifflin|pied piper|techcorp|logoipsum|lorem|logoipsum)\b|^(logo|brand|company|client|partner|customer)[\s_-]?\d*$|placeholder/i;
const LOGO_MIN = 3;
const NAME_MAX = 24;

const namesIn = (region: El): { names: string[]; logos: number } => {
  const names: string[] = [];
  let logos = 0;

  for (const el of walk(region)) {
    if (el.tag === 'img' || el.tag === 'svg') {
      logos += 1;
      names.push(el.attrs.alt ?? '', el.attrs['aria-label'] ?? '', el.attrs.title ?? '', (el.attrs.src ?? '').split('/').pop()?.replace(/\.\w+$/, '') ?? '');
    }

    const own = textOf(el);
    if (el.children.every((c) => typeof c === 'string') && own && own.length <= NAME_MAX) {
      names.push(own);
    }
  }

  return { names: names.map((n) => n.trim()).filter(Boolean), logos };
};

export function fakeLogoWall(page: Page): string[] {
  const lines = page.blocks.filter((b) => TRUST_LINE.test(b.text) && b.text.length < 60);

  return lines.flatMap((line) => {
    const region = [line.el.parent, line.el.parent?.parent].find((el): el is El => !!el && namesIn(el).logos >= LOGO_MIN);
    const found = region ? namesIn(region).names.filter((n) => PLACEHOLDER_BRAND.test(n) && !TRUST_LINE.test(n)) : [];

    return found.length > 0 ? [`${line.text}: ${found.slice(0, 4).join(', ')}`] : [];
  });
}

const BADGE_CLASS = /^(badge|pill|chip|announcement|announce|rounded-full)$|badge|pill/;
const BADGE_MAX_TEXT = 50;

const previousElement = (el: El): El | null => {
  const siblings = el.parent?.children.filter((c): c is El => typeof c !== 'string') ?? [];
  const at = siblings.indexOf(el);

  return at > 0 ? siblings[at - 1] : null;
};

export function pillBadgeHero(page: Page): string[] {
  const h1 = elements(page).find((el) => el.tag === 'h1');
  const before = h1 ? previousElement(h1) : null;

  if (!before || textOf(before).length > BADGE_MAX_TEXT || !textOf(before)) {
    return [];
  }

  return classesOf(before).some((c) => BADGE_CLASS.test(c)) ? [`${textOf(before)} above the headline`] : [];
}
