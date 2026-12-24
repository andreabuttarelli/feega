import { el } from '../dom';
import { wordEm } from './headline-fit';
import { Device, LookLayout, SampleShape, type Look } from './model';

const UPPERCASE = 'uppercase';
const SECONDARY_ACTION = 'Learn more';

const vars = (look: Look): [string, string][] => {
  const { palette } = look;

  return [
    ['--s-page', palette.page],
    ['--s-surface', palette.surface],
    ['--s-ink', palette.ink],
    ['--s-muted', palette.muted],
    ['--s-accent', palette.accent],
    ['--s-on-accent', palette.onAccent],
    ['--s-line', palette.line],
    ['--s-spot', palette.spot],
    ['--s-display', `'${look.display}', serif`],
    ['--s-body', `'${look.body}', sans-serif`],
    ['--s-weight', String(look.displayWeight)],
    ['--s-track', look.displayTracking],
    ['--s-case', look.displayCase],
    ['--s-word-em', String(wordEm(look.headline, look.displayCase === UPPERCASE))],
    ['--s-radius', `${look.radius}px`]
  ];
};

const nav = (look: Look) => el('div', { class: 's-nav' }, el('span', { class: 's-brand', text: look.brand }), el('span', { class: 's-links' }, ...look.nav.map((label) => el('span', { text: label }))));

const badge = (look: Look) => (look.layout === LookLayout.Clean ? [el('span', { class: 's-badge' }, el('i'), el('span', { text: look.section }))] : []);

const actions = (look: Look) => el('div', { class: 's-actions' }, el('span', { class: 's-button', text: look.button }), ...(look.layout === LookLayout.Clean ? [el('span', { class: 's-ghost', text: SECONDARY_ACTION })] : []));

const card = (item: Look['items'][number]) => el('div', { class: 's-card' }, el('div', { class: 's-card-title', text: item.title }), el('div', { class: 's-card-line', text: item.line }));

const stat = (item: Look['items'][number]) => el('div', { class: 's-stat' }, el('div', { class: 's-stat-value', text: item.title }), el('div', { class: 's-stat-line', text: item.line }));

const bar = (height: number) => {
  const node = el('i');
  node.style.height = `${height}%`;

  return node;
};

const row = (cells: string[], kind: string) => el('div', { class: `s-row ${kind}` }, ...cells.map((cell) => el('span', { text: cell })));

const dashboard = (look: Look) =>
  el(
    'div',
    { class: 's-dash' },
    el('div', { class: 's-side' }, el('span', { class: 's-brand', text: look.brand }), ...look.nav.map((label, at) => el('span', { class: `s-side-link${at === 0 ? ' on' : ''}`, text: label }))),
    el(
      'div',
      { class: 's-main' },
      el('div', { class: 's-top' }, el('h3', { class: 's-headline', text: look.headline }), el('span', { class: 's-button', text: look.button })),
      el('div', { class: 's-stats' }, ...look.items.map(stat)),
      el('div', { class: 's-chart' }, el('div', { class: 's-sec-title', text: 'Last 7 days' }), el('div', { class: 's-bars' }, ...(look.dash?.bars ?? []).map(bar))),
      el('div', { class: 's-table' }, row(look.dash?.head ?? [], 'head'), ...(look.dash?.rows ?? []).map((cells) => row(cells, 'body')))
    )
  );

const task = (item: Look['items'][number]) => el('div', { class: 's-task' }, el('i'), el('div', { class: 's-task-text' }, el('div', { class: 's-card-title', text: item.title }), el('div', { class: 's-card-line', text: item.line })));

const appScreen = (look: Look) =>
  el('div', { class: 's-app' }, nav(look), el('div', { class: 's-app-head' }, el('h3', { class: 's-headline', text: look.headline }), el('span', { class: 's-button', text: look.button })), el('div', { class: 's-sec-title', text: look.section }), el('div', { class: 's-tasks' }, ...look.items.map(task)));

const product = (item: Look['items'][number]) => el('div', { class: 's-product' }, el('div', { class: 's-shot' }), el('div', { class: 's-card-title', text: item.title }), el('div', { class: 's-card-line', text: item.line }));

const shop = (look: Look) =>
  el('div', { class: 's-shop' }, nav(look), el('div', { class: 's-hero' }, el('h3', { class: 's-headline', text: look.headline }), actions(look)), el('div', { class: 's-sec-title', text: look.section }), el('div', { class: 's-products' }, ...look.items.map(product)));

const page = (look: Look) => el('div', { class: 's-page' }, nav(look), el('div', { class: 's-hero' }, ...badge(look), el('h3', { class: 's-headline', text: look.headline }), el('p', { class: 's-lede', text: look.lede }), actions(look)), el('div', { class: 's-section' }, el('div', { class: 's-sec-title', text: look.section }), el('div', { class: 's-items' }, ...look.items.map(card))));

const BODY: Record<SampleShape, (look: Look) => HTMLElement> = { [SampleShape.Page]: page, [SampleShape.Dashboard]: dashboard, [SampleShape.App]: appScreen, [SampleShape.Shop]: shop };

export const sampleOf = (look: Look, device: Device = Device.Card) => {
  const root = el('div', { class: `np-sample s-${look.layout} c-${look.composition} dn-${look.density} sc-${look.scale} d-${device} shape-${look.shape}` }, BODY[look.shape](look));
  vars(look).forEach(([name, value]) => root.style.setProperty(name, value));

  return root;
};

const swatch = (colour: string) => {
  const node = el('span', { class: 'swatch', title: colour });
  node.style.setProperty('--c', colour);

  return node;
};

export const swatches = (look: Look) => {
  const { page, surface, ink, muted, accent } = look.palette;

  return el('div', { class: 'np-swatches' }, ...[page, surface, ink, muted, accent].map(swatch));
};
