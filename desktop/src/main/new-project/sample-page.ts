import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { WORD_EM_MAX, WORD_EM_MIN, isUppercase, wordEm } from '../../../../packages/home-ui/src/new-project/headline-fit';
import { SampleShape, type Look } from '../../../../packages/home-ui/src/new-project/model';

export type Tone = { page: string; ink: string; surface: string; muted: string; accent: string; onAccent: string; line: string; spot: string };

export type Part = { name: string; node: Node };

export type Sample = { cls: string; parts: Part[] };

type Node = { tag: string; cls: string; text?: string; kids: Node[] };

enum Syntax {
  Jsx = 'className',
  Html = 'class'
}

const JSX_STACKS = [Stack.ReactVite, Stack.Next];
const INDENT = '  ';
const CHART_LABEL = 'Last 7 days';
const BAR_FLOOR = 8;

const h = (tag: string, cls: string, ...rest: (Node | string)[]): Node => {
  const [first] = rest;
  if (typeof first === 'string') {
    return { tag, cls, text: first, kids: [] };
  }

  return { tag, cls, kids: rest as Node[] };
};

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\{/g, '&#123;');

const markup = (node: Node, syntax: Syntax, depth: number): string => {
  const pad = INDENT.repeat(depth);
  const open = `<${node.tag} ${syntax}="${node.cls}">`;
  if (node.text !== undefined) {
    return `${pad}${open}${escaped(node.text)}</${node.tag}>`;
  }
  if (node.kids.length === 0) {
    return `${pad}<${node.tag} ${syntax}="${node.cls}"></${node.tag}>`;
  }

  return `${pad}${open}\n${node.kids.map((kid) => markup(kid, syntax, depth + 1)).join('\n')}\n${pad}</${node.tag}>`;
};

const headline = (look: Look) => h('h1', `pg-headline pg-w-${wordEm(look.headline, isUppercase(look.headline))}`, look.headline);

const nav = (look: Look) => h('nav', 'pg-nav', h('span', 'pg-brand', look.brand), h('span', 'pg-links', ...look.nav.map((label) => h('a', 'pg-link', label))));

const stat = (item: Look['items'][number]) => h('div', 'pg-card pg-stat', h('div', 'pg-stat-value', item.title), h('div', 'pg-line', item.line));

const cell = (text: string) => h('span', 'pg-cell', text);

const rowOf = (cells: string[], cls: string) => h('div', `pg-row ${cls}`, ...cells.map(cell));

const barOf = (height: number) => ({ tag: 'i', cls: `pg-bar h-${Math.max(BAR_FLOOR, Math.round(height / 10) * 10)}`, kids: [] }) as Node;

const dashboard = (look: Look): Part[] => [
  { name: 'Sidebar', node: h('aside', 'pg-side', h('span', 'pg-brand', look.brand), ...look.nav.map((label, at) => h('a', at === 0 ? 'pg-link on' : 'pg-link', label))) },
  { name: 'Header', node: h('header', 'pg-top', h('span', 'pg-brand pg-brand-top', look.brand), headline(look), h('button', 'pg-button', look.button)) },
  { name: 'Stats', node: h('section', 'pg-stats', ...look.items.map(stat)) },
  { name: 'Chart', node: h('section', 'pg-card pg-chart', h('h2', 'pg-sec', CHART_LABEL), h('div', 'pg-bars', ...(look.dash?.bars ?? []).map(barOf))) },
  { name: 'Table', node: h('section', 'pg-card pg-table', rowOf(look.dash?.head ?? [], 'head'), ...(look.dash?.rows ?? []).map((cells) => rowOf(cells, 'body'))) }
];

const page = (look: Look): Part[] => [
  { name: 'Nav', node: nav(look) },
  { name: 'Hero', node: h('header', 'pg-hero', headline(look), h('p', 'pg-lede', look.lede), h('button', 'pg-button', look.button)) },
  { name: 'Features', node: h('section', 'pg-section', h('h2', 'pg-sec', look.section), h('div', 'pg-items', ...look.items.map((item) => h('div', 'pg-card', h('h3', 'pg-card-title', item.title), h('p', 'pg-line', item.line))))) }
];

const app = (look: Look): Part[] => [
  { name: 'Nav', node: nav(look) },
  { name: 'Header', node: h('header', 'pg-top', headline(look), h('button', 'pg-button', look.button)) },
  { name: 'Tasks', node: h('section', 'pg-section', h('h2', 'pg-sec', look.section), h('div', 'pg-tasks', ...look.items.map((item) => h('div', 'pg-card pg-task', h('h3', 'pg-card-title', item.title), h('p', 'pg-line', item.line))))) }
];

const shop = (look: Look): Part[] => [
  { name: 'Nav', node: nav(look) },
  { name: 'Hero', node: h('header', 'pg-hero', headline(look), h('button', 'pg-button', look.button)) },
  { name: 'Products', node: h('section', 'pg-section', h('h2', 'pg-sec', look.section), h('div', 'pg-items', ...look.items.map((item) => h('div', 'pg-card', h('div', 'pg-shot'), h('h3', 'pg-card-title', item.title), h('p', 'pg-line', item.line))))) }
];

const PARTS: Record<SampleShape, (look: Look) => Part[]> = {
  [SampleShape.Dashboard]: dashboard,
  [SampleShape.Page]: page,
  [SampleShape.App]: app,
  [SampleShape.Shop]: shop
};

export const sampleOf = (look: Look): Sample => ({
  cls: `pg pg-${look.shape} c-${look.composition} dn-${look.density} sc-${look.scale} ly-${look.layout}`,
  parts: PARTS[look.shape](look)
});

const reactSource = (sample: Sample, entry: string): string => {
  const components = sample.parts.map((part) => `function ${part.name}() {\n  return (\n${markup(part.node, Syntax.Jsx, 2)}\n  );\n}\n`);
  const tags = sample.parts.map((part) => `${INDENT.repeat(3)}<${part.name} />`).join('\n');

  return `${components.join('\n')}\nexport default function ${entry}() {\n  return (\n    <main className="${sample.cls}">\n${tags}\n    </main>\n  );\n}\n`;
};

const templateOf = (sample: Sample, depth: number) => `${INDENT.repeat(depth)}<main class="${sample.cls}">\n${sample.parts.map((part) => markup(part.node, Syntax.Html, depth + 1)).join('\n')}\n${INDENT.repeat(depth)}</main>`;

const MAIN = /<main>[\s\S]*<\/main>/;

const ENTRY_NAME: Partial<Record<Stack, string>> = { [Stack.ReactVite]: 'App', [Stack.Next]: 'Page' };

export const pageSource = (stack: Stack, sample: Sample, current: string): string => {
  if (JSX_STACKS.includes(stack)) {
    return reactSource(sample, ENTRY_NAME[stack] ?? 'App');
  }

  return current.replace(MAIN, () => templateOf(sample, 1).trimStart());
};

const GAPS = { compact: [12, 14], regular: [20, 20], roomy: [32, 28] };
const SIZES = { small: 28, regular: 36, large: 52 };
const BAR_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

export const pageCss = (look: Look, tone: Tone): string => {
  const { page: bg, ink, surface, muted, accent, onAccent, line, spot } = tone;
  const var_ = (name: string) => `var(${name})`;
  const gaps = Object.entries(GAPS).map(([name, [gap, pad]]) => `.dn-${name} { --gap: ${gap}px; --pad: ${pad}px; }`);
  const sizes = Object.entries(SIZES).map(([name, size]) => `.sc-${name} { --h: ${size}px; }`);
  const words = Array.from({ length: WORD_EM_MAX - WORD_EM_MIN + 1 }, (_, at) => `.pg-w-${WORD_EM_MIN + at} { --word-em: ${WORD_EM_MIN + at}; }`);
  const bars = [BAR_FLOOR, ...BAR_STEPS].map((step) => `.pg-bar.h-${step} { height: ${step}%; }`);

  return `
.pg { background: ${var_(bg)}; color: ${var_(ink)}; font-family: var(--font-body); box-sizing: border-box; }
.pg *, .pg *::before, .pg *::after { box-sizing: inherit; }
${gaps.join('\n')}
${sizes.join('\n')}
${words.join('\n')}
.pg-headline { font-family: var(--font-display); font-size: min(var(--h), calc((100vw - 2 * var(--pad, 32px)) * 0.55 / var(--word-em, 8))); line-height: 1.05; margin: 0; }
.pg-sec { font-size: 14px; font-weight: 500; margin: 0 0 var(--gap); color: ${var_(muted)}; }
.pg-line { margin: 0; font-size: 14px; color: ${var_(muted)}; }
.pg-brand { font-family: var(--font-display); font-weight: 600; }
.pg-button { flex: none; white-space: nowrap; border: 0; cursor: pointer; font: inherit; font-weight: 500; padding: 12px 18px; min-height: 44px; border-radius: var(--radius); background: ${var_(accent)}; color: ${var_(onAccent)}; }
.pg-card { background: ${var_(surface)}; border: 1px solid ${var_(line)}; border-radius: var(--radius); padding: var(--pad); }
.pg-card-title { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
.pg-link { color: inherit; text-decoration: none; padding: 10px 12px; border-radius: var(--radius); display: block; }
.pg-link.on { background: ${var_(surface)}; }
.pg-nav { display: flex; justify-content: space-between; align-items: center; padding: var(--pad) calc(var(--pad) * 1.5); border-bottom: 1px solid ${var_(line)}; }
.pg-links { display: flex; gap: 8px; }
.pg-hero { display: flex; flex-direction: column; align-items: flex-start; gap: var(--gap); padding: calc(var(--pad) * 3) calc(var(--pad) * 1.5); }
.pg-lede { margin: 0; max-width: 56ch; color: ${var_(muted)}; }
.pg-section { padding: calc(var(--pad) * 1.5); }
.pg-items, .pg-products { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--gap); }
.pg-tasks { display: flex; flex-direction: column; gap: var(--gap); }
.pg-shot { aspect-ratio: 4 / 3; border-radius: var(--radius); background: ${var_(line)}; margin-bottom: var(--gap); }
.pg-top { display: flex; align-items: center; justify-content: space-between; gap: var(--gap); }
.pg-brand-top { display: none; }
.pg-app .pg-top, .pg-shop .pg-hero { padding: calc(var(--pad) * 1.5); }
.pg-dashboard { display: grid; grid-template-columns: 220px 1fr; grid-template-areas: 'side top' 'side stats' 'side table' 'side chart'; grid-template-rows: auto auto 1fr auto; gap: var(--gap); padding: var(--pad); }
.pg-dashboard > * { min-width: 0; }
.pg-side { grid-area: side; display: flex; flex-direction: column; gap: 4px; padding-right: var(--pad); border-right: 1px solid ${var_(line)}; }
.pg-side .pg-brand { padding: 10px 12px; }
.pg-dashboard .pg-top { grid-area: top; }
.pg-stats { grid-area: stats; display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--gap); }
.pg-stat-value { font-family: var(--font-display); font-size: 26px; margin-bottom: 4px; }
.pg-chart { grid-area: chart; display: flex; flex-direction: column; }
.pg-bars { display: flex; align-items: flex-end; gap: 10px; flex: 1; min-height: 220px; }
.pg-bar { flex: 1; background: ${var_(spot)}; border-radius: calc(var(--radius) / 2); }
${bars.join('\n')}
.pg-table { grid-area: table; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; }
.pg-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--gap); padding: 6px 0; border-bottom: 1px solid ${var_(line)}; font-size: 14px; }
.pg-row.head { color: ${var_(muted)}; }
.pg-row.body:last-child { border-bottom: 0; }
.c-second.pg-dashboard { grid-template-columns: 1fr; grid-template-areas: 'side' 'top' 'stats' 'chart' 'table'; grid-template-rows: auto auto auto auto 1fr; }
.c-second .pg-side { flex-direction: row; align-items: center; gap: 18px; padding: 0 0 var(--pad); border-right: 0; border-bottom: 1px solid ${var_(line)}; }
.c-second .pg-side .pg-brand { margin-right: auto; }
.c-second .pg-stat:not(:first-child) { display: none; }
.c-second .pg-stats { grid-template-columns: 1fr; }
.c-second .pg-stat-value { font-size: calc(var(--h) * 1.8); }
.c-third.pg-dashboard { grid-template-columns: 1fr 1fr; grid-template-areas: 'top top' 'stats stats' 'chart table'; grid-template-rows: auto auto 1fr; }
.c-third .pg-brand-top { display: block; }
.c-third .pg-side { display: none; }
.c-second.pg-page .pg-hero, .c-second.pg-shop .pg-hero { align-items: center; text-align: center; }
.c-second.pg-page .pg-lede { margin-inline: auto; }
.c-third.pg-page, .c-third.pg-shop { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: 'nav nav' 'hero list'; align-items: start; }
.c-third.pg-page .pg-nav, .c-third.pg-shop .pg-nav { grid-area: nav; }
.c-third.pg-page .pg-hero, .c-third.pg-shop .pg-hero { grid-area: hero; }
.c-third.pg-page .pg-section, .c-third.pg-shop .pg-section { grid-area: list; }
.c-third .pg-items { grid-template-columns: 1fr; }
.c-second.pg-app .pg-tasks { display: grid; grid-template-columns: 1fr 1fr; }
.ly-poster .pg-headline { position: relative; padding-top: 18px; }
.ly-poster .pg-headline::before { content: ''; position: absolute; top: 0; left: 0; width: 56px; height: 4px; background: ${var_(accent)}; }
.ly-glow { background: radial-gradient(ellipse 90% 55% at 50% 0%, color-mix(in srgb, ${var_(accent)} 36%, transparent), transparent 70%), ${var_(bg)}; }
.ly-glow .pg-button { border-radius: 999px; box-shadow: 0 0 24px color-mix(in srgb, ${var_(accent)} 50%, transparent); }
.ly-board .pg-nav, .ly-board .pg-side { border-color: ${var_(ink)}; }
.ly-board .pg-button { border: 2px solid ${var_(ink)}; box-shadow: 4px 4px 0 ${var_(ink)}; font-weight: 700; }
.ly-board .pg-card { border: 2px solid ${var_(ink)}; }
@media (max-width: 720px) {
  .pg-dashboard, .c-second.pg-dashboard, .c-third.pg-dashboard { grid-template-columns: 1fr; grid-template-areas: 'top' 'stats' 'chart' 'table'; }
  .pg-side, .c-second .pg-side { display: none; }
  .pg-brand-top, .c-second .pg-brand-top { display: block; }
  .pg-stats, .pg-items, .pg-products, .c-second.pg-app .pg-tasks { grid-template-columns: 1fr; }
  .c-third.pg-page, .c-third.pg-shop { grid-template-columns: 1fr; grid-template-areas: 'nav' 'hero' 'list'; }
  .pg-links { display: none; }
  .pg-top { flex-wrap: wrap; }
}
`;
};
