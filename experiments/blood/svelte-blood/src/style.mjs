// Static CSS cascade + Tailwind utilities -> kit.Style fields (Blood source values).
import { float, ident } from './types.mjs';

export const INHERITED = ['fg', 'size', 'weight', 'line', 'text', 'mono'];
const NAMED = { white: 'ffffff', black: '000000', red: 'ff0000', green: '008000', blue: '0000ff', gray: '808080', grey: '808080', orange: 'ffa500', yellow: 'ffff00', silver: 'c0c0c0', navy: '000080', purple: '800080' };
// Tailwind shades 50,100..900,950
const PALETTE = {
  slate: 'f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 334155 1e293b 0f172a 020617',
  gray: 'f9fafb f3f4f6 e5e7eb d1d5db 9ca3af 6b7280 4b5563 374151 1f2937 111827 030712',
  zinc: 'fafafa f4f4f5 e4e4e7 d4d4d8 a1a1aa 71717a 52525b 3f3f46 27272a 18181b 09090b',
  neutral: 'fafafa f5f5f5 e5e5e5 d4d4d4 a3a3a3 737373 525252 404040 262626 171717 0a0a0a',
  red: 'fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d 450a0a',
  amber: 'fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 b45309 92400e 78350f 451a03',
  green: 'f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 15803d 166534 14532d 052e16',
  blue: 'eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a 172554',
  indigo: 'eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 4338ca 3730a3 312e81 1e1b4b',
};
const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const TEXT_SIZES = { xs: [12, 16], sm: [14, 20], base: [16, 24], lg: [18, 28], xl: [20, 28], '2xl': [24, 32], '3xl': [30, 36], '4xl': [36, 40], '5xl': [48, 48] };
const RADII = { none: 0, sm: 2, '': 4, md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, full: 9999 };
const MAXW = { xs: 320, sm: 384, md: 448, lg: 512, xl: 576, '2xl': 672, '3xl': 768, '4xl': 896, '5xl': 1024, '6xl': 1152, '7xl': 1280 };
const WEIGHTS = { normal: '.Regular', medium: '.Medium', semibold: '.Semibold', bold: '.Bold', extrabold: '.Bold', light: '.Regular', bolder: '.Bold' };
export const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 };

export function color(v, theme) {
  v = String(v).trim().toLowerCase();
  let m;
  if (v === 'transparent' || v === 'none') return 'kit.NONE';
  if ((m = v.match(/^var\(\s*--([\w-]+)\s*(?:,\s*([^)]+))?\)$/))) {
    const k = theme?.field(m[1]);
    return k ? `th.${k}` : m[2] ? color(m[2], theme) : null;
  }
  if (NAMED[v]) v = '#' + NAMED[v];
  if ((m = v.match(/^#([0-9a-f]{3,8})$/))) {
    let h = m[1];
    if (h.length < 6) h = [...h].map((c) => c + c).join('');
    if (h.length === 8) return `kit.rgba(0x${h.slice(0, 6)}, ${float(+(parseInt(h.slice(6), 16) / 255).toFixed(3))})`;
    return h.length === 6 ? `kit.rgb(0x${h})` : null;
  }
  if ((m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/))) {
    const hex = [m[1], m[2], m[3]].map((x) => Math.min(255, +x).toString(16).padStart(2, '0')).join('');
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4];
    return a === 1 ? `kit.rgb(0x${hex})` : `kit.rgba(0x${hex}, ${float(a)})`;
  }
  return null;
}
export function px(v) {
  const m = String(v).trim().match(/^(-?[\d.]+)(px|rem|em|pt)?$/);
  if (!m) return null;
  return +m[1] * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1);
}
const F = (n) => float(n);
const size = (v) => (v === '100%' || v === '100vw' || v === '100vh' ? '.Fill' : v === 'auto' ? '.Auto' : px(v) === null ? null : `.Px(${F(px(v))})`);
const box = (prefix, vals) => {
  const [t, r = t, b = t, l = r] = vals;
  return { [prefix + 't']: t, [prefix + 'r']: r, [prefix + 'b']: b, [prefix + 'l']: l };
};

/** One CSS declaration -> style fields, or null when kit cannot represent it. */
export function declaration(prop, value, theme) {
  const v = value.replace(/\s*!important/, '').trim();
  const num = () => { const n = px(v); return n === null || n < 0 ? null : F(n); };
  const one = (k, x) => (x === null || x === undefined ? null : { [k]: x });
  switch (prop) {
    case 'padding': case 'margin': {
      const parts = v.split(/\s+/), p = prop[0];
      const vals = parts.map((x) => (x === 'auto' ? 'auto' : px(x) === null || px(x) < 0 ? null : F(px(x))));
      if (vals.includes(null)) return null;
      const out = box(p, vals);
      if (p === 'm') {
        if (out.ml === 'auto' && out.mr === 'auto') out.center = 'true';
        for (const k of ['mt', 'mr', 'mb', 'ml']) if (out[k] === 'auto') { if (k === 'ml' && !out.center) out._mlAuto = true; delete out[k]; }
      }
      return out;
    }
    case 'padding-top': return one('pt', num());
    case 'padding-right': return one('pr', num());
    case 'padding-bottom': return one('pb', num());
    case 'padding-left': return one('pl', num());
    case 'margin-top': return one('mt', num());
    case 'margin-right': return one('mr', num());
    case 'margin-bottom': return one('mb', num());
    case 'margin-left': return v === 'auto' ? { _mlAuto: true } : one('ml', num());
    case 'gap': return one('gap', px(v.split(/\s+/)[0]) === null ? null : F(px(v.split(/\s+/)[0])));
    case 'width': return one('w', size(v));
    case 'height': return one('h', size(v));
    case 'min-height': return v === '100vh' || v === '100%' ? { h: '.Fill' } : one('min_h', num());
    case 'min-width': return one('min_w', num());
    case 'max-width': return one('max_w', num());
    case 'max-height': return one('max_h', num());
    case 'display': return ['flex', 'grid', 'block', 'inline-flex', 'none', 'inline-block', 'inline'].includes(v) ? { _display: v.replace('inline-flex', 'flex') } : null;
    case 'flex-direction': return v === 'row' ? { _dir: 'row' } : v === 'column' ? { _dir: 'col' } : null;
    case 'flex': return /^1\b/.test(v) ? { _grow: true } : v === 'none' ? {} : null;
    case 'flex-grow': return v === '0' ? {} : { _grow: true };
    case 'flex-shrink': case 'cursor': case 'box-sizing': case 'outline': case 'user-select': case '-webkit-font-smoothing': return {};
    case 'align-items': return one('align', { center: '.Center', 'flex-start': '.Start', start: '.Start', 'flex-end': '.End', end: '.End', stretch: '.Stretch' }[v]);
    case 'justify-content': return one('justify', { center: '.Center', 'flex-start': '.Start', 'flex-end': '.End', 'space-between': '.Between', 'space-around': '.Around', 'space-evenly': '.Evenly' }[v]);
    case 'background': case 'background-color': return one('bg', color(v, theme));
    case 'color': return v === 'inherit' ? {} : one('fg', color(v, theme));
    case 'border': {
      if (v === 'none' || v === '0') return { border_w: '0.0' };
      const m = v.match(/^([\d.]+px)\s+solid\s+(.+)$/);
      const c = m && color(m[2], theme);
      return c ? { border_w: F(px(m[1])), border: c } : null;
    }
    case 'border-color': return one('border', color(v, theme));
    case 'border-width': return one('border_w', num());
    case 'border-radius': return v === '50%' ? { radius: '9999.0' } : one('radius', num());
    case 'opacity': return one('opacity', isNaN(+v) ? null : F(+v));
    case 'font-size': return one('size', num());
    case 'font-weight': return one('weight', WEIGHTS[v] ?? (+v >= 700 ? '.Bold' : +v >= 600 ? '.Semibold' : +v >= 500 ? '.Medium' : +v ? '.Regular' : null));
    case 'line-height': return /^[\d.]+$/.test(v) ? { _leading: +v } : one('line', num());
    case 'text-align': return one('text', { left: '.Start', center: '.Center', right: '.End' }[v]);
    case 'font-family': return /mono/i.test(v) ? { mono: 'true' } : {};
    case 'overflow': case 'overflow-y': case 'overflow-x': return v === 'hidden' ? { clip: 'true' } : v === 'auto' || v === 'scroll' ? { _scroll: true } : {};
    case 'grid-template-columns': {
      const m = v.match(/^repeat\(\s*(\d+)\s*,/);
      if (m) return { _cols: +m[1] };
      return /^(1fr\s*)+$/.test(v) ? { _cols: v.trim().split(/\s+/).length } : null;
    }
    default: return null;
  }
}

/** One Tailwind utility (without variant prefixes) -> fields, or null when unknown. */
export function utility(name, theme) {
  const d = (p, v) => declaration(p, v, theme);
  let m;
  const fixed = {
    flex: { _display: 'flex' }, 'inline-flex': { _display: 'flex' }, grid: { _display: 'grid' }, block: { _display: 'block' }, hidden: { _display: 'none' },
    'flex-row': { _dir: 'row' }, 'flex-col': { _dir: 'col' }, 'flex-1': { _grow: true }, grow: { _grow: true }, 'flex-grow': { _grow: true },
    'ml-auto': { _mlAuto: true }, 'mr-auto': { _mrAuto: true }, 'mx-auto': { center: 'true' }, 'text-left': { text: '.Start' }, 'text-center': { text: '.Center' }, 'text-right': { text: '.End' },
    'font-mono': { mono: 'true' }, truncate: { clip: 'true' }, border: { border_w: '1.0' }, 'w-full': { w: '.Fill' }, 'h-full': { h: '.Fill' }, 'h-screen': { h: '.Fill' }, 'min-h-screen': { h: '.Fill' },
  };
  if (fixed[name]) return { ...fixed[name] };
  if (/^(cursor-|antialiased|select-|outline-none|shrink|flex-shrink|font-sans)/.test(name)) return {};
  const arb = name.match(/-\[([^\]]+)\]$/)?.[1]?.replace(/_/g, ' ');
  if ((m = name.match(/^(p|m)([trblxy]?)-(\[[^\]]+\]|[\d.]+|px)$/))) {
    const n = m[3] === 'px' ? 1 : arb ? px(arb) : +m[3] * 4;
    if (n === null) return null;
    const sides = { '': 'trbl', x: 'lr', y: 'tb' }[m[2]] ?? m[2];
    return Object.fromEntries([...sides].map((s) => [m[1] + s, F(n)]));
  }
  if ((m = name.match(/^(gap|space-y|space-x|w|h|min-w|min-h|max-w|max-h)-(\[[^\]]+\]|[\d.]+|px)$/))) {
    const n = arb ? (arb === '100%' ? '.Fill' : px(arb)) : m[2] === 'px' ? 1 : +m[2] * 4;
    if (n === null) return null;
    if (m[1] === 'w' || m[1] === 'h') return { [m[1]]: n === '.Fill' ? n : `.Px(${F(n)})` };
    if (n === '.Fill') return null;
    return { [m[1].startsWith('space') ? 'gap' : m[1].replace('-', '_')]: F(n) };
  }
  if ((m = name.match(/^max-w-(\w+)$/)) && MAXW[m[1]]) return { max_w: F(MAXW[m[1]]) };
  if ((m = name.match(/^items-(start|center|end|stretch)$/))) return d('align-items', m[1]);
  if ((m = name.match(/^justify-(start|center|end|between|around|evenly)$/))) return d('justify-content', ['between', 'around', 'evenly'].includes(m[1]) ? 'space-' + m[1] : m[1]);
  if ((m = name.match(/^text-(xs|sm|base|lg|xl|[2-5]xl)$/))) return { size: F(TEXT_SIZES[m[1]][0]), line: F(TEXT_SIZES[m[1]][1]) };
  if ((m = name.match(/^font-(normal|light|medium|semibold|bold|extrabold)$/))) return { weight: WEIGHTS[m[1]] };
  if ((m = name.match(/^rounded(?:-(none|sm|md|lg|xl|2xl|3xl|full))?$/))) return { radius: F(RADII[m[1] ?? '']) };
  if (name.startsWith('rounded-[') && px(arb) !== null) return { radius: F(px(arb)) };
  if ((m = name.match(/^border-(\d+)$/))) return { border_w: F(+m[1]) };
  if ((m = name.match(/^grid-cols-(\d+)$/))) return { _cols: +m[1] };
  if ((m = name.match(/^overflow(?:-[xy])?-(auto|scroll|hidden)$/))) return d('overflow', m[1]);
  if ((m = name.match(/^opacity-(\d+)$/))) return { opacity: F(+m[1] / 100) };
  if ((m = name.match(/^leading-(none|tight|snug|normal|relaxed|loose)$/))) return { _leading: { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 }[m[1]] };
  if ((m = name.match(/^(text|bg|border)-(.+)$/))) {
    const key = { text: 'fg', bg: 'bg', border: 'border' }[m[1]];
    let val = m[2], alpha;
    const a = val.match(/^(.*)\/(\d+)$/);
    if (a) { val = a[1]; alpha = +a[2] / 100; }
    if (m[1] === 'text' && arb && px(arb) !== null) return { size: F(px(arb)) };
    let c = null, s;
    if (arb) c = color(arb, theme);
    else if ((s = val.match(/^([a-z]+)-(\d+)$/)) && PALETTE[s[1]] && SHADES.includes(s[2])) c = `kit.rgb(0x${PALETTE[s[1]].split(' ')[SHADES.indexOf(s[2])]})`;
    else if (val === 'white' || val === 'black' || val === 'transparent') c = color(val, theme);
    else if (theme?.field(val)) c = `th.${theme.field(val)}`;
    if (c === null) return null;
    if (alpha !== undefined) {
      const hex = c.match(/^kit\.rgb\((0x\w+)\)$/);
      if (!hex) return null;
      c = `kit.rgba(${hex[1]}, ${F(alpha)})`;
    }
    return { [key]: c };
  }
  return null;
}

/** Custom properties that parse as colours become fields of the Theme struct. */
export class Theme {
  constructor() { this.light = new Map(); this.dark = new Map(); }
  add(name, value, dark) {
    const c = color(value, this);
    if (!c || c.startsWith('th.') || c === 'kit.NONE') return;
    (dark ? this.dark : this.light).set(this.key(name), c);
  }
  key(name) { return ident(name.replace(/^--/, '').replace(/^color-/, '').replace(/-/g, '_')); }
  field(name) {
    const k = this.key(name);
    return this.light.has(k) || this.dark.has(k) || k === 'fg' || k === 'bg' ? k : null;
  }
  emit() {
    const light = new Map([['fg', 'kit.rgb(0x111111)'], ['bg', 'kit.rgb(0xffffff)'], ...this.light]);
    const dark = new Map([...light, ['fg', 'kit.rgb(0xf5f5f5)'], ['bg', 'kit.rgb(0x111111)'], ...this.dark]);
    for (const k of this.dark.keys()) if (!light.has(k)) light.set(k, this.dark.get(k));
    const lit = (m, d) => `kit_theme(${d}, ${[...light.keys()].map((k) => m.get(k) ?? light.get(k)).join(', ')})`;
    const keys = [...light.keys()];
    const make = (m, d) => `Theme { dark: ${d}, ${keys.map((k) => `${k}: ${m.get(k) ?? light.get(k)}`).join(', ')} }`;
    return `namespace app.theme\n\n@derive(Copy, Eq) pub struct Theme {\n    pub dark: bool\n${keys.map((k) => `    pub ${k}: kit.Color\n`).join('')}}\n\npub fn theme(dark: bool) -> Theme {\n    if dark {\n        ${make(dark, true)}\n    } else {\n        ${make(light, false)}\n    }\n}\n`;
  }
}

/** Flattens a stylesheet into rules; records custom properties in the theme. */
export function cssRules(sheet, source, theme, unsupported) {
  const rules = [];
  const visit = (nodes, ctx) => {
    for (const n of nodes) {
      if (n.type === 'Atrule') {
        const q = `${n.name} ${n.prelude}`;
        const bp = n.prelude.match(/min-width:\s*(\d+)px/);
        if (n.name === 'theme') visit([{ type: 'Rule', prelude: null, block: n.block }], ctx);
        else if (n.name === 'media' && /prefers-color-scheme:\s*dark/.test(n.prelude)) visit(n.block.children, { ...ctx, dark: true });
        else if (n.name === 'media' && bp) visit(n.block.children, { ...ctx, min: +bp[1] });
        else if (!['import', 'tailwind', 'plugin', 'source', 'layer', 'custom-variant', 'font-face'].includes(n.name)) unsupported?.(n.start, `@${q} rule`);
        else if (n.name === 'layer' && n.block) visit(n.block.children, ctx);
        continue;
      }
      if (n.type !== 'Rule') continue;
      const decls = n.block.children.filter((c) => c.type === 'Declaration');
      if (decls.length < n.block.children.length) unsupported?.(n.start, 'nested CSS rule');
      const selectors = n.prelude ? n.prelude.children.map((s) => source.slice(s.start, s.end).replace(/:global\(([^)]*)\)/g, '$1').trim()) : [':root'];
      for (const sel of selectors) {
        const dark = ctx.dark || /(^|\s|:root|html)\.dark\b/.test(sel) || /\[data-theme=.?dark/.test(sel);
        if (/^(:root|html|\.dark|body|:root\.dark|html\.dark|\[data-theme=.?dark.?\])$/.test(sel)) {
          const vars = decls.filter((c) => c.property.startsWith('--'));
          for (const c of vars) theme.add(c.property, c.value, dark);
          // Page-wide colours become the theme's; other global declarations are reported.
          for (const c of decls.filter((c) => !c.property.startsWith('--'))) {
            const key = { color: 'fg', background: 'bg', 'background-color': 'bg' }[c.property];
            const ref = c.value.match(/^var\(\s*--([\w-]+)\s*\)$/)?.[1];
            const set = dark ? theme.dark : theme.light;
            const val = ref ? set.get(theme.key(ref)) ?? theme.light.get(theme.key(ref)) : color(c.value, theme);
            if (key && val) set.set(key, val);
            else if (!['margin', 'padding', 'box-sizing', 'color-scheme', '-webkit-font-smoothing'].includes(c.property) || !/^(0|border-box|light dark|light|dark|antialiased)$/.test(c.value)) unsupported?.(n.start, `\`${sel} { ${c.property} }\``);
          }
          continue;
        }
        let rest = sel.replace(/^(:root|html)?\.dark\s+/, ''), hover = false;
        rest = rest.replace(/:hover$/, () => ((hover = true), ''));
        let disabled = false;
        rest = rest.replace(/:disabled$/, () => ((disabled = true), ''));
        const tokens = rest.split(/\s*(>)\s*|\s+/).filter(Boolean);
        const parts = [];
        let child = false, ok = !!rest;
        for (const t of tokens) {
          if (t === '>') { child = true; continue; }
          const m = t.match(/^([a-zA-Z][\w-]*|\*)?((?:\.[\w-]+)*)$/);
          if (!m) { ok = false; break; }
          parts.push({ tag: m[1] === '*' ? undefined : m[1], classes: m[2].split('.').filter(Boolean), child });
          child = false;
        }
        if (!ok) { unsupported?.(n.start, `selector \`${sel}\``); continue; }
        const spec = parts.reduce((s, p) => s + p.classes.length * 10 + (p.tag ? 1 : 0), hover ? 10 : 0);
        rules.push({ parts, decls, hover, disabled, dark, min: ctx.min, spec, at: n.start, start: n.start });
      }
    }
  };
  visit(sheet ?? [], {});
  return rules;
}

const hit = (p, el) => (!p.tag || p.tag === el.tag) && p.classes.every((c) => el.classes.has(c));
function matches(parts, chain) {
  let i = chain.length - 1;
  if (!hit(parts.at(-1), chain[i])) return false;
  for (let k = parts.length - 2; k >= 0; k--) {
    const direct = parts[k + 1].child;
    i--;
    while (i >= 0 && !hit(parts[k], chain[i]) && !direct) i--;
    if (i < 0 || !hit(parts[k], chain[i])) return false;
  }
  return true;
}

/**
 * Style of the last element of `chain` under the active conditions.
 * env: {dark, width, classes:Set}; returns {st, bad:[..]}.
 */
export function resolve(chain, rules, inline, theme, env = {}) {
  const el = chain.at(-1);
  const st = {}, bad = [];
  const apply = (fields, hover) => {
    if (!hover) return Object.assign(st, fields);
    if (fields.bg) st.hover_bg = fields.bg;
    return Object.keys(fields).every((k) => k === 'bg');
  };
  const list = rules.filter((r) => (!r.dark || env.dark) && (!r.min || (env.width ?? 0) >= r.min) && (!r.disabled || env.disabled) && matches(r.parts, chain));
  list.sort((a, b) => a.spec - b.spec);
  for (const r of list) for (const d of r.decls) {
    if (d.property.startsWith('--')) continue;
    const f = declaration(d.property, d.value, theme);
    if (!f) bad.push(`${d.property}: ${d.value}`);
    else if (apply(f, r.hover) === false) bad.push(`:hover ${d.property}`);
  }
  // Tailwind: base utilities first, then variants in breakpoint order.
  const rank = (c) => c.split(/:(?![^[]*\])/).slice(0, -1).reduce((s, v) => s + (BREAKPOINTS[v] ?? (v === 'dark' ? 5000 : 1)), 0);
  for (const cls of [...el.classes].sort((a, b) => rank(a) - rank(b))) {
    const parts = cls.split(/:(?![^[]*\])/), base = parts.pop();
    let on = true, hover = false;
    for (const v of parts) {
      if (v === 'hover') hover = true;
      else if (v === 'dark') on &&= !!env.dark;
      else if (v === 'disabled') on &&= !!env.disabled;
      else if (BREAKPOINTS[v]) on &&= (env.width ?? 0) >= BREAKPOINTS[v];
      else { bad.push(cls); on = false; }
    }
    if (!on) continue;
    const f = utility(base, theme);
    if (!f) { if (!rules.some((r) => r.parts.some((p) => p.classes.includes(cls)))) bad.push(cls); }
    else if (apply(f, hover) === false) bad.push(cls);
  }
  for (const d of inline ?? []) {
    const f = declaration(d.property, d.value, theme);
    if (f) Object.assign(st, f); else bad.push(`${d.property}: ${d.value}`);
  }
  return { st, bad };
}
export const inlineDecls = (s) => s.split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf(':'); return { property: x.slice(0, i).trim(), value: x.slice(i + 1).trim() }; });
export const literal = (st) => {
  const f = Object.entries(st).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `${k}: ${v}`);
  return f.length ? `kit.Style { ${f.join(', ')} }` : 'kit.Style {}';
};
