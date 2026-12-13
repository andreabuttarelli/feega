export type Decl = { readonly prop: string; readonly value: string };
export type Rule = { readonly selector: string; readonly decls: readonly Decl[] };

export type Rgb = { readonly r: number; readonly g: number; readonly b: number };

const STRIP_COMMENTS = /\/\*[\s\S]*?\*\//g;
const RULE = /([^{}]+)\{([^{}]*)\}/g;
const COLOR_PROPS = /^(color|background|background-color|background-image|border(-[a-z]+)*|outline(-color)?|fill|stroke|box-shadow|text-shadow|text-decoration-color|caret-color|accent-color|--[\w-]+)$/;
const HEX = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const FUNC_COLOR = /\b(rgba?|hsla?)\(\s*([^()]*)\)/gi;
const URL_VALUE = /url\([^)]*\)/gi;
const GRADIENT = /(?:repeating-)?(?:linear|radial|conic)-gradient\(/i;
const PX_PER_REM = 16;
const NEUTRAL_SPREAD = 12;
const QUANT = 16;
const FULL_RADIUS_PX = 999;

export function splitDecls(body: string): Decl[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;

    if (char === ';' && depth <= 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(body.slice(start));

  return parts.flatMap((part): Decl[] => {
    const at = part.indexOf(':');
    if (at < 1) {
      return [];
    }

    return [{ prop: part.slice(0, at).trim().toLowerCase(), value: part.slice(at + 1).replace(/!important/gi, '').trim() }];
  });
}

export function parseRules(css: string): Rule[] {
  const clean = css.replace(STRIP_COMMENTS, '');

  return [...clean.matchAll(RULE)].map((m) => ({ selector: m[1].trim(), decls: splitDecls(m[2]) }));
}

export const inlineRule = (style: string): Rule => ({ selector: '[style]', decls: splitDecls(style) });

const quant = (n: number) => Math.round(n / QUANT);

function hslToRgb(h: number, s: number, l: number): Rgb {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };

  return { r: f(0), g: f(8), b: f(4) };
}

function fromHex(hex: string): Rgb {
  const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;

  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16) };
}

function fromFunction(kind: string, args: string): Rgb | null {
  if (/var\(/.test(args)) {
    return null;
  }

  const nums = args.split(/[\s,/]+/).filter(Boolean).slice(0, 3).map((n) => parseFloat(n));
  if (nums.length < 3 || nums.some(Number.isNaN)) {
    return null;
  }

  if (kind.startsWith('rgb')) {
    return { r: nums[0], g: nums[1], b: nums[2] };
  }

  return hslToRgb(((nums[0] % 360) + 360) % 360, nums[1] / 100, nums[2] / 100);
}

export function colorsIn(value: string): Rgb[] {
  const bare = value.replace(URL_VALUE, '');
  const hexes = [...bare.matchAll(HEX)].map((m) => fromHex(m[1]));
  const funcs = [...bare.matchAll(FUNC_COLOR)].flatMap((m) => fromFunction(m[1].toLowerCase(), m[2]) ?? []);

  return [...hexes, ...funcs];
}

export const hueOf = ({ r, g, b }: Rgb): { hue: number; sat: number; light: number } => {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const light = (max + min) / 2;
  const delta = max - min;

  if (delta === 0) {
    return { hue: 0, sat: 0, light };
  }

  const sat = delta / (1 - Math.abs(2 * light - 1));
  const raw = max === R ? ((G - B) / delta) % 6 : max === G ? (B - R) / delta + 2 : (R - G) / delta + 4;

  return { hue: ((raw * 60) % 360 + 360) % 360, sat, light };
};

const PURPLE_FROM = 235;
const PURPLE_TO = 300;
const PURPLE_MIN_SAT = 0.3;
const PURPLE_MIN_LIGHT = 0.2;
const PURPLE_MAX_LIGHT = 0.85;

export const isPurple = (rgb: Rgb): boolean => {
  const { hue, sat, light } = hueOf(rgb);

  return hue >= PURPLE_FROM && hue <= PURPLE_TO && sat >= PURPLE_MIN_SAT && light >= PURPLE_MIN_LIGHT && light <= PURPLE_MAX_LIGHT;
};

const isNeutral = ({ r, g, b }: Rgb) => Math.max(r, g, b) - Math.min(r, g, b) <= NEUTRAL_SPREAD;


export type CssFacts = {
  readonly rules: readonly Rule[];
  readonly colors: readonly string[];
  readonly hexLiterals: number;
  readonly varReads: number;
  readonly fontSizes: readonly string[];
  readonly radii: readonly string[];
  readonly families: readonly string[];
  readonly gradients: readonly string[];
  readonly centredSelectors: readonly string[];
};

const sizeKey = (value: string): string | null => {
  const m = /^(-?\d*\.?\d+)(px|rem|em)$/.exec(value.trim());
  if (m) {
    const px = parseFloat(m[1]) * (m[2] === 'px' ? 1 : PX_PER_REM);
    return `${Math.round(px * 2) / 2}px`;
  }

  return /^(clamp|min|max|calc)\(/.test(value.trim()) ? value.trim().replace(/\s+/g, '') : null;
};

const radiusKeys = (value: string): string[] =>
  value
    .split(/[\s/]+/)
    .filter(Boolean)
    .flatMap((token) => {
      const m = /^(\d*\.?\d+)(px|rem|em|%)$/.exec(token);
      if (!m || parseFloat(m[1]) === 0) {
        return [];
      }

      if (m[2] === '%') {
        return [];
      }

      const px = parseFloat(m[1]) * (m[2] === 'px' ? 1 : PX_PER_REM);
      return px >= FULL_RADIUS_PX ? [] : [`${Math.round(px)}px`];
    });

const familyKey = (value: string): string | null => {
  if (/var\(|^inherit$|^initial$/i.test(value)) {
    return null;
  }

  const first = value.split(',')[0].trim().replace(/^['"]|['"]$/g, '').toLowerCase();
  return first || null;
};

export function analyzeCss(rules: readonly Rule[]): CssFacts {
  const colors = new Set<string>();
  const sizes = new Set<string>();
  const radii = new Set<string>();
  const families = new Set<string>();
  const gradients: string[] = [];
  const centred: string[] = [];
  let hexLiterals = 0;
  let varReads = 0;

  for (const rule of rules) {
    const isFontFace = rule.selector.startsWith('@font-face');
    const isKeyframe = /^(from|to|\d+%)(\s*,\s*(from|to|\d+%))*$/.test(rule.selector);

    for (const { prop, value } of rule.decls) {
      varReads += (value.match(/var\(--/g) ?? []).length;

      if (COLOR_PROPS.test(prop) && !isFontFace) {
        for (const rgb of colorsIn(value)) {
          if (!isNeutral(rgb)) {
            colors.add(`${quant(rgb.r)}.${quant(rgb.g)}.${quant(rgb.b)}`);
          }
        }
        hexLiterals += (value.replace(URL_VALUE, '').match(HEX) ?? []).length;
      }

      if (GRADIENT.test(value)) {
        gradients.push(value);
      }

      if (prop === 'font-size' && !isFontFace && !isKeyframe) {
        const key = sizeKey(value);
        if (key) {
          sizes.add(key);
        }
      }

      if (/^border(-[a-z]+)*-radius$/.test(prop) && !isKeyframe) {
        radiusKeys(value).forEach((key) => radii.add(key));
      }

      if (prop === 'font-family' && !isFontFace) {
        const key = familyKey(value);
        if (key) {
          families.add(key);
        }
      }

      if (prop === 'text-align' && /^center$/i.test(value)) {
        centred.push(rule.selector);
      }
    }
  }

  return {
    rules,
    colors: [...colors],
    hexLiterals,
    varReads,
    fontSizes: [...sizes],
    radii: [...radii],
    families: [...families],
    gradients,
    centredSelectors: centred
  };
}

