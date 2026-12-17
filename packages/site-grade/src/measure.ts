import { backdrop, chroma, contrast, hex, over, parseColor, px, scan, selectorOf, type Node } from './scan';
import type { Check, Finding } from './types';

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n));
const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const TOP = 3;

const ICON_FONT = /icon|awesome|symbols|glyph|material|fontello|emoji|dingbat/;
const SYSTEM_FONT = /^(system-ui|-apple-system|blinkmacsystemfont|segoe ui|ui-sans-serif|ui-serif|ui-monospace|sf pro[\w ]*|helvetica neue|helvetica|arial|roboto|sans-serif|serif|monospace)$/;
const HEADING = /^h[1-6]$/;

const textNodes = (nodes: readonly Node[]) => nodes.filter((n) => n.textChars > 0 && n.fs > 0 && n.rect.width > 2 && n.rect.height > 2);

const familyOf = (n: Node): string => {
  const first = n.cs.fontFamily.split(',')[0].trim().replace(/^['"]|['"]$/g, '').toLowerCase();
  return SYSTEM_FONT.test(first) && first !== 'monospace' && !first.includes('mono') ? 'system-ui stack' : first;
};

function tally<T>(items: readonly T[], keyOf: (item: T) => string, weight: (item: T) => number = () => 1) {
  const map = new Map<string, { weight: number; sample: T }>();
  for (const item of items) {
    const key = keyOf(item);
    const entry = map.get(key);
    if (entry) {
      entry.weight += weight(item);
    } else {
      map.set(key, { weight: weight(item), sample: item });
    }
  }
  return [...map.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.weight - a.weight);
}

const sel = (n: Node) => selectorOf(n.el);

export function fontFamilies(nodes: readonly Node[]): Check {
  const text = textNodes(nodes).filter((n) => !ICON_FONT.test(familyOf(n)));
  const total = text.reduce((s, n) => s + n.textChars, 0) || 1;
  const used = tally(text, familyOf, (n) => n.textChars).filter((f) => f.weight / total >= 0.03);
  const penalty = clamp((used.length - 2) * 12, 36);

  return {
    penalty,
    note: `${used.length} font ${used.length === 1 ? 'family' : 'families'}`,
    findings: penalty === 0 ? [] : used.slice(2).map((f) => ({ title: 'Too many font families', selector: sel(f.sample), value: `${f.key} (${pct(f.weight / total)} of text)`, penalty: penalty / Math.max(1, used.length - 2) }))
  };
}

export function typeScale(nodes: readonly Node[]): Check {
  const text = textNodes(nodes).filter((n) => n.fs >= FINE_PRINT_MIN);
  const total = text.reduce((s, n) => s + n.textChars, 0) || 1;
  const sizes = tally(text, (n) => `${Math.round(n.fs * 2) / 2}`, (n) => n.textChars).filter((s) => s.weight / total >= 0.01).sort((a, b) => parseFloat(a.key) - parseFloat(b.key));
  const count = sizes.length;
  const countPenalty = clamp((count - 8) * 5, 40);

  const close: { a: string; b: string; sample: Node }[] = [];
  for (let i = 1; i < sizes.length; i++) {
    const ratio = parseFloat(sizes[i].key) / parseFloat(sizes[i - 1].key);
    if (ratio < 1.12) {
      close.push({ a: sizes[i - 1].key, b: sizes[i].key, sample: sizes[i].sample });
    }
  }
  const closePenalty = clamp(close.length * 4, 24);

  const findings: Finding[] = [];
  if (countPenalty > 0) {
    findings.push({ title: 'Too many font sizes', selector: sel(sizes[sizes.length - 1].sample), value: `${count} sizes: ${sizes.map((s) => s.key).join(', ')}px`, penalty: countPenalty });
  }
  for (const pair of close) {
    findings.push({ title: 'Near-duplicate font sizes', selector: sel(pair.sample), value: `${pair.a}px vs ${pair.b}px`, penalty: closePenalty / close.length });
  }

  return { penalty: countPenalty + closePenalty, note: `${count} font sizes${close.length ? `, ${close.length} near-duplicate` : ''}`, findings };
}

const CHAR_WIDTH_EM = 0.5;
const FINE_PRINT_MIN = 12;
const FINE_PRINT_PX = 14;
const LONG_TEXT = 100;
const MAX_MEASURE = 95;
const MIN_MEASURE = 25;

export function lineLength(nodes: readonly Node[]): Check {
  const paras = textNodes(nodes).filter((n) => n.textChars >= LONG_TEXT && n.fs <= 28 && n.fs >= FINE_PRINT_PX);
  const cpl = (n: Node) => (n.rect.width - px(n.cs.paddingLeft) - px(n.cs.paddingRight)) / (n.fs * CHAR_WIDTH_EM);
  const bad = paras.filter((n) => cpl(n) > MAX_MEASURE || (cpl(n) < MIN_MEASURE && n.rect.height > n.fs * 3));
  const penalty = paras.length ? clamp((bad.length / paras.length) * 60, 30) : 0;
  const widest = [...bad].sort((a, b) => Math.abs(cpl(b) - 70) - Math.abs(cpl(a) - 70));

  return {
    penalty,
    note: paras.length ? `${bad.length} of ${paras.length} paragraphs outside 25–95 characters per line` : 'no long paragraphs to measure',
    findings: widest.slice(0, TOP).map((n) => ({ title: cpl(n) > MAX_MEASURE ? 'Line too long to read' : 'Line too narrow', selector: sel(n), value: `~${Math.round(cpl(n))} characters per line at ${n.fs}px (target 45–75)`, penalty: penalty / bad.length }))
  };
}

const lineHeightRatio = (n: Node): number => {
  const lh = n.cs.lineHeight;
  return lh === 'normal' ? 1.2 : px(lh) / n.fs;
};

export function lineHeight(nodes: readonly Node[]): Check {
  const body = textNodes(nodes).filter((n) => n.textChars >= 40 && n.fs <= 24 && !HEADING.test(n.tag));
  const heads = textNodes(nodes).filter((n) => HEADING.test(n.tag) && n.fs >= 28);
  const badBody = body.filter((n) => lineHeightRatio(n) < 1 || lineHeightRatio(n) > 2);
  const badHeads = heads.filter((n) => lineHeightRatio(n) > 1.4 || lineHeightRatio(n) < 0.7);
  const total = body.length + heads.length;
  const bad = [...badBody, ...badHeads];
  const penalty = total ? clamp((bad.length / total) * 50, 25) : 0;

  return {
    penalty,
    note: total ? `${bad.length} of ${total} text blocks with off line height` : 'no body text to measure',
    findings: bad.slice(0, TOP).map((n) => ({
      title: HEADING.test(n.tag) ? 'Heading line height off' : 'Body line height off',
      selector: sel(n),
      value: `${round1(lineHeightRatio(n))} × at ${n.fs}px (target ${HEADING.test(n.tag) ? '0.7–1.15 for display, up to 1.3' : '1.0–2.0, 1.4–1.7 ideal'})`,
      penalty: penalty / bad.length
    }))
  };
}

const colourKey = (c: { r: number; g: number; b: number }) => `${Math.round(c.r / 16)}.${Math.round(c.g / 16)}.${Math.round(c.b / 16)}`;
const NEUTRAL_SPREAD = 14;

export function palette(nodes: readonly Node[]): Check {
  const seen: { key: string; hex: string; sample: Node; weight: number }[] = [];
  const add = (value: string, n: Node, weight: number) => {
    const c = parseColor(value);
    if (c.a < 0.5 || chroma(c) <= NEUTRAL_SPREAD) {
      return;
    }
    const key = colourKey(c);
    const hit = seen.find((s) => s.key === key);
    if (hit) {
      hit.weight += weight;
    } else {
      seen.push({ key, hex: hex(c), sample: n, weight });
    }
  };

  for (const n of nodes) {
    if (n.textChars > 0) {
      add(n.cs.color, n, n.textChars);
    }
    add(n.cs.backgroundColor, n, Math.sqrt(n.rect.width * n.rect.height) / 4);
    if (px(n.cs.borderTopWidth) > 0) {
      add(n.cs.borderTopColor, n, 1);
    }
  }

  const total = seen.reduce((s, c) => s + c.weight, 0) || 1;
  const major = seen.filter((c) => c.weight / total >= 0.01).sort((a, b) => b.weight - a.weight);
  const penalty = clamp((major.length - 6) * 4, 36);

  return {
    penalty,
    note: `${major.length} chromatic colours in use`,
    findings: penalty === 0 ? [] : major.slice(6, 6 + TOP).map((c) => ({ title: 'Palette too wide', selector: sel(c.sample), value: `${c.hex}, colour #${major.indexOf(c) + 1} of ${major.length}`, penalty: penalty / TOP }))
  };
}

export type ContrastFail = { node: Node; ratio: number; required: number };

const LARGE_PX = 24;
const INVISIBLE_RATIO = 1.1;
const LARGE_BOLD_PX = 18.66;

export function contrastFailures(nodes: readonly Node[]): { fails: ContrastFail[]; checked: number } {
  const fails: ContrastFail[] = [];
  let checked = 0;

  for (const n of textNodes(nodes)) {
    const under = backdrop(n.el);
    if (!under) {
      continue;
    }

    checked += 1;
    const fg = over(parseColor(n.cs.color), under);
    const large = n.fs >= LARGE_PX || (n.fs >= LARGE_BOLD_PX && parseInt(n.cs.fontWeight, 10) >= 700);
    const required = large ? 3 : 4.5;
    const ratio = contrast(fg, under);

    if (ratio < required && ratio >= INVISIBLE_RATIO) {
      fails.push({ node: n, ratio, required });
    }
  }

  return { fails, checked };
}

export function textContrast(nodes: readonly Node[], cap: number, title: string): Check {
  const { fails, checked } = contrastFailures(nodes);
  const share = checked ? fails.length / checked : 0;
  const penalty = clamp(share * 120, cap);
  const worst = [...fails].sort((a, b) => a.ratio - b.ratio);

  return {
    penalty,
    note: checked ? `${fails.length} of ${checked} text elements fail WCAG AA contrast` : 'contrast not measurable',
    findings: worst.slice(0, TOP).map((f) => ({ title, selector: sel(f.node), value: `${round1(f.ratio)}:1, needs ${f.required}:1 (${hex(parseColor(f.node.cs.color))} text)`, penalty: penalty / Math.min(TOP, worst.length) }))
  };
}

const spacingProps = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'marginTop', 'marginBottom', 'rowGap', 'columnGap'] as const;
const HALF_STEPS = new Set([2, 6]);
const MAX_SPACE = 160;
const HALF_STEP_COST = 0.35;

const onScale = (v: number) => Math.abs(v / 4 - Math.round(v / 4)) < 0.06 || HALF_STEPS.has(Math.round(v));

export function spacingScale(nodes: readonly Node[]): Check {
  const values = new Map<number, { count: number; sample: Node }>();
  let total = 0;
  let off = 0;

  for (const n of nodes) {
    for (const prop of spacingProps) {
      const raw = n.cs[prop];
      const v = px(raw);
      if (v < 1 || v > MAX_SPACE || raw === 'normal') {
        continue;
      }

      const key = Math.round(v * 2) / 2;
      const entry = values.get(key);
      total += 1;
      off += onScale(v) ? 0 : Math.abs(v / 2 - Math.round(v / 2)) < 0.06 ? HALF_STEP_COST : 1;
      if (entry) {
        entry.count += 1;
      } else {
        values.set(key, { count: 1, sample: n });
      }
    }
  }

  const share = total ? off / total : 0;
  const distinct = values.size;
  const offPenalty = clamp((share - 0.15) * 80, 45);
  const spreadPenalty = clamp((distinct - 20) * 1.5, 12);
  const offValues = [...values.entries()].filter(([v]) => !onScale(v)).sort((a, b) => b[1].count - a[1].count);

  return {
    penalty: offPenalty + spreadPenalty,
    note: `${pct(1 - share)} of spacing values on a 4px scale, ${distinct} distinct values`,
    findings: offValues.slice(0, TOP).map(([v, e]) => ({ title: 'Spacing off the 4px scale', selector: sel(e.sample), value: `${v}px used ${e.count}×`, penalty: (offPenalty + spreadPenalty) / TOP }))
  };
}

export function alignment(nodes: readonly Node[], viewport: number): Check {
  const items = textNodes(nodes).filter((n) => n.rect.width > 24 && n.rect.height > 8 && n.textChars >= 3);
  const keyOf = (n: Node) => (n.cs.textAlign === 'center' && Math.abs(n.rect.left + n.rect.width / 2 - viewport / 2) < 4 ? 'centre' : `${Math.round(n.rect.left / 8) * 8}`);
  const groups = tally(items, keyOf);
  const top = groups.slice(0, 8);
  const covered = top.reduce((s, g) => s + g.weight, 0);
  const coverage = items.length ? covered / items.length : 1;
  const penalty = clamp((0.75 - coverage) * 100, 30);
  const strays = groups.slice(8);

  return {
    penalty,
    note: items.length ? `${pct(coverage)} of text sits on 6 shared alignment lines` : 'no text to align',
    findings: penalty === 0 ? [] : strays.slice(0, TOP).map((g) => ({ title: 'Stray alignment line', selector: sel(g.sample), value: `left edge at ${g.key}px, ${g.weight}× (${groups.length} lines in total)`, penalty: penalty / TOP }))
  };
}

export function overflow(nodes: readonly Node[], doc: Document): Check {
  const root = doc.documentElement;
  const width = root.clientWidth;
  const scroll = root.scrollWidth;
  const over1 = scroll - width;

  if (over1 <= 1) {
    return { penalty: 0, note: `no horizontal overflow at ${width}px`, findings: [] };
  }

  const wide = nodes.filter((n) => n.rect.right > width + 1 && n.cs.position !== 'fixed').sort((a, b) => b.rect.right - a.rect.right);

  return {
    penalty: clamp(20 + over1 / 8, 40),
    note: `page scrolls sideways: ${scroll}px content in ${width}px`,
    findings: wide.slice(0, TOP).map((n) => ({ title: 'Horizontal overflow', selector: sel(n), value: `right edge at ${Math.round(n.rect.right)}px, viewport ${width}px`, penalty: 20 }))
  };
}

export function headings(nodes: readonly Node[]): Check {
  const hs = nodes.filter((n) => HEADING.test(n.tag));
  const h1 = hs.filter((n) => n.tag === 'h1');
  const shown = hs.filter((h) => h.rect.width > 2 && h.rect.height > 2);
  const findings: Finding[] = [];
  let penalty = 0;

  if (h1.length === 0) {
    penalty += 30;
    findings.push({ title: 'No h1', selector: 'document', value: 'the page has no visible h1', penalty: 30 });
  }

  if (h1.length > 1) {
    penalty += 6;
    findings.push({ title: 'More than one h1', selector: sel(h1[1]), value: `${h1.length} h1 elements`, penalty: 6 });
  }

  let prev = 0;
  let skips = 0;
  for (const h of hs) {
    const level = Number(h.tag[1]);
    if (prev && level > prev + 1) {
      skips += 1;
      findings.push({ title: 'Skipped heading level', selector: sel(h), value: `h${prev} followed by h${level}`, penalty: 8 });
    }
    prev = level;
  }
  penalty += clamp(skips * 8, 24);

  const avg = new Map<number, number[]>();
  shown.filter((h) => h.fs >= 18).forEach((h) => avg.set(Number(h.tag[1]), [...(avg.get(Number(h.tag[1])) ?? []), h.fs]));
  const levels = [...avg.keys()].sort();
  let inverted = 0;
  for (let i = 1; i < levels.length; i++) {
    const a = mean(avg.get(levels[i - 1])!);
    const b = mean(avg.get(levels[i])!);
    if (b > a * 1.05) {
      inverted += 1;
      findings.push({ title: 'Lower heading bigger than its parent', selector: `h${levels[i]}`, value: `h${levels[i]} ${round1(b)}px vs h${levels[i - 1]} ${round1(a)}px`, penalty: 10 });
    }
  }
  penalty += clamp(inverted * 10, 20);

  return { penalty, note: `${h1.length} h1, ${hs.length} headings, ${skips} skipped level${skips === 1 ? '' : 's'}`, findings };
}

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;

const isButtonLike = (n: Node): boolean => {
  if (n.tag === 'button' || n.el.getAttribute('role') === 'button' || (n.tag === 'input' && /submit|button/.test((n.el as HTMLInputElement).type))) {
    return true;
  }

  if (n.tag !== 'a') {
    return false;
  }

  const bg = parseColor(n.cs.backgroundColor);
  const bordered = px(n.cs.borderTopWidth) > 0 && parseColor(n.cs.borderTopColor).a > 0.3;
  return (bg.a > 0.3 || bordered) && px(n.cs.paddingLeft) >= 8 && n.rect.height >= 28;
};

export const labelOf = (n: Node) => ((n.el as HTMLElement).innerText || (n.el as HTMLInputElement).value || n.el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28);

export const buttons = (nodes: readonly Node[]) => nodes.filter((n) => isButtonLike(n) && labelOf(n).length > 0);

export const emphasis = (n: Node): number => {
  const bg = parseColor(n.cs.backgroundColor);
  const under = backdrop(n.el.parentElement);
  if (bg.a < 0.3 || !under) {
    return chroma(parseColor(n.cs.color)) > 90 ? 1.6 : 1;
  }
  return Math.max(contrast(over(bg, under), under), chroma(bg) > 90 ? 2 : 1);
};

export function ctaProminence(nodes: readonly Node[], viewportH: number): Check {
  const fold = buttons(nodes).filter((n) => n.rect.top < viewportH && n.rect.bottom > 0);

  if (fold.length === 0) {
    return { penalty: 25, note: 'no button or CTA above the fold', findings: [{ title: 'No CTA above the fold', selector: 'first viewport', value: `0 buttons in the first ${viewportH}px`, penalty: 25 }] };
  }

  const ranked = fold.map((n) => ({ n, e: emphasis(n) })).sort((a, b) => b.e - a.e);
  const best = ranked[0];
  const strong = ranked.filter((r) => r.e >= 2);
  const findings: Finding[] = [];
  let penalty = 0;

  if (best.e < 2) {
    penalty += 15;
    findings.push({ title: 'CTA does not stand out', selector: sel(best.n), value: `"${labelOf(best.n)}" is ${round1(best.e)}:1 against its surroundings (needs 2:1)`, penalty: 15 });
  }

  const signatures = new Set(strong.map((r) => `${hex(parseColor(r.n.cs.backgroundColor))}`));
  if (signatures.size > 2) {
    penalty += 10;
    findings.push({ title: 'Competing primary actions', selector: sel(strong[2].n), value: `${signatures.size} differently coloured emphasised buttons above the fold`, penalty: 10 });
  }

  return { penalty, note: `${fold.length} CTA${fold.length === 1 ? '' : 's'} above the fold, best "${labelOf(best.n)}" at ${round1(best.e)}:1`, findings };
}

export function buttonVariety(nodes: readonly Node[]): Check {
  const bs = buttons(nodes).filter((n) => !n.el.closest('nav, header, footer, aside, [role="dialog"], [role="navigation"]'));
  const sig = (n: Node) => `${colourKey(parseColor(n.cs.backgroundColor))}|${rad(n)}|${Math.round(n.fs)}|${n.cs.fontWeight}`;
  const groups = tally(bs, sig);
  const radii = new Set(bs.map((n) => rad(n)));
  const variantPenalty = clamp((groups.length - 6) * 6, 40);
  const radiusPenalty = radii.size > 2 ? clamp((radii.size - 2) * 6, 18) : 0;

  const findings: Finding[] = groups.slice(6, 6 + TOP).map((g) => ({
    title: 'Extra button style',
    selector: sel(g.sample),
    value: `"${labelOf(g.sample)}" ${hex(parseColor(g.sample.cs.backgroundColor))}, radius ${rad(g.sample)}px, ${Math.round(g.sample.fs)}px/${g.sample.cs.fontWeight} (${groups.length} styles for ${bs.length} buttons)`,
    penalty: variantPenalty / TOP
  }));

  if (radiusPenalty > 0) {
    findings.push({ title: 'Button radii differ', selector: sel(bs[0]), value: `radii used: ${[...radii].sort((a, b) => a - b).join(', ')}px`, penalty: radiusPenalty });
  }

  return { penalty: variantPenalty + radiusPenalty, note: bs.length ? `${groups.length} button styles across ${bs.length} buttons` : 'no buttons found', findings };
}

export function linkVariety(nodes: readonly Node[]): Check {
  const links = nodes.filter((n) => n.tag === 'a' && n.textChars > 0 && !isButtonLike(n));
  const sig = (n: Node) => `${colourKey(parseColor(n.cs.color))}|${n.cs.textDecorationLine}|${parseInt(n.cs.fontWeight, 10) >= 600 ? 'b' : 'r'}`;
  const groups = tally(links, sig);
  const penalty = clamp((groups.length - 4) * 6, 24);

  return {
    penalty,
    note: links.length ? `${groups.length} link styles across ${links.length} links` : 'no text links found',
    findings: groups.slice(4, 4 + TOP).map((g) => ({ title: 'Extra link style', selector: sel(g.sample), value: `${hex(parseColor(g.sample.cs.color))}, ${g.sample.cs.textDecorationLine}, weight ${g.sample.cs.fontWeight} (${g.weight}×)`, penalty: penalty / TOP }))
  };
}

export function radiusVariety(nodes: readonly Node[]): Check {
  const surfaces = nodes.filter((n) => px(n.cs.borderTopLeftRadius) > 0 && n.rect.width < 1400 && (parseColor(n.cs.backgroundColor).a > 0.3 || px(n.cs.borderTopWidth) > 0));
  const groups = tally(surfaces, (n) => `${rad(n)}`).filter((g) => parseFloat(g.key) < 200);
  const penalty = clamp((groups.length - 6) * 4, 20);

  return {
    penalty,
    note: `${groups.length} corner radii`,
    findings: groups.slice(6, 6 + TOP).map((g) => ({ title: 'Too many corner radii', selector: sel(g.sample), value: `${g.key}px (${groups.length} radii: ${groups.slice(0, 8).map((x) => x.key).join(', ')})`, penalty: penalty / TOP }))
  };
}

export function altText(doc: Document): Check {
  const imgs = Array.from(doc.querySelectorAll('img')).filter((i) => {
    const r = i.getBoundingClientRect();
    return r.width > 24 && r.height > 24 && i.getAttribute('role') !== 'presentation' && i.getAttribute('aria-hidden') !== 'true';
  });
  const missing = imgs.filter((i) => !i.hasAttribute('alt'));
  const penalty = clamp(missing.length * 4, 35);

  return {
    penalty,
    note: imgs.length ? `${missing.length} of ${imgs.length} images without alt` : 'no images',
    findings: missing.slice(0, TOP).map((i) => ({ title: 'Image without alt text', selector: selectorOf(i), value: `src …${(i.getAttribute('src') ?? '').slice(-36)}`, penalty: penalty / Math.min(TOP, missing.length) }))
  };
}

const TAP_MIN = 24;

export function tapTargets(nodes: readonly Node[]): Check {
  const targets = nodes.filter((n) => {
    const interactive = n.tag === 'button' || n.tag === 'select' || (n.tag === 'input' && (n.el as HTMLInputElement).type !== 'hidden') || (n.tag === 'a' && n.el.hasAttribute('href'));
    if (!interactive || (n.rect.width <= 2 && n.rect.height <= 2)) {
      return false;
    }
    const inlineInText = n.tag === 'a' && n.cs.display === 'inline' && !!n.el.closest('p, li, span, h1, h2, h3, h4, h5, h6, td');
    return !inlineInText;
  });
  const spaced = (n: Node) => {
    const cx = n.rect.left + n.rect.width / 2;
    const cy = n.rect.top + n.rect.height / 2;
    const r = TAP_MIN / 2;
    return !targets.some((o) => o !== n && o.rect.left < cx + r && o.rect.right > cx - r && o.rect.top < cy + r && o.rect.bottom > cy - r);
  };
  const small = targets.filter((n) => (n.rect.width < TAP_MIN || n.rect.height < TAP_MIN) && !spaced(n));
  const penalty = targets.length ? clamp((small.length / targets.length) * 80, 30) : 0;

  return {
    penalty,
    note: targets.length ? `${small.length} of ${targets.length} tap targets under ${TAP_MIN}px` : 'no tap targets',
    findings: small.sort((a, b) => a.rect.width * a.rect.height - b.rect.width * b.rect.height).slice(0, TOP).map((n) => ({ title: 'Tap target too small', selector: sel(n), value: `${Math.round(n.rect.width)}×${Math.round(n.rect.height)}px (WCAG 2.2 minimum ${TAP_MIN}×${TAP_MIN})`, penalty: penalty / TOP }))
  };
}

export function unnamedControls(nodes: readonly Node[], doc: Document): Check {
  const unnamed = nodes.filter((n) => {
    if (n.tag === 'button' || (n.tag === 'a' && n.el.hasAttribute('href'))) {
      if (n.cs.position === 'absolute' && n.el.children.length === 0 && !!n.el.parentElement?.querySelector('h1, h2, h3, h4, p')) {
        return false;
      }
      return !(n.el.textContent ?? '').trim() && !n.el.getAttribute('aria-label') && !n.el.getAttribute('aria-labelledby') && !n.el.getAttribute('title') && !n.el.querySelector('img[alt]:not([alt=""])');
    }
    if (n.tag === 'input' || n.tag === 'textarea' || n.tag === 'select') {
      const t = (n.el as HTMLInputElement).type;
      return t !== 'hidden' && t !== 'submit' && t !== 'button' && !n.el.getAttribute('aria-label') && !n.el.getAttribute('aria-labelledby') && !n.el.getAttribute('title') && !(n.el.id && doc.querySelector(`label[for="${CSS.escape(n.el.id)}"]`)) && !n.el.closest('label') && !n.el.getAttribute('placeholder');
    }
    return false;
  });
  const noLang = !doc.documentElement.lang;
  const penalty = clamp(unnamed.length * 4, 20) + (noLang ? 5 : 0);
  const findings: Finding[] = unnamed.slice(0, TOP).map((n) => ({ title: 'Control without an accessible name', selector: sel(n), value: `<${n.tag}> has no text, label or aria-label`, penalty: 4 }));

  if (noLang) {
    findings.push({ title: 'Missing page language', selector: 'html', value: 'no lang attribute', penalty: 5 });
  }

  return { penalty, note: `${unnamed.length} unnamed controls${noLang ? ', no html lang' : ''}`, findings };
}


const PILL_PX = 100;
function rad(n: Node): number {
  const r = Math.round(px(n.cs.borderTopLeftRadius));
  return r >= PILL_PX ? PILL_PX : r;
}
