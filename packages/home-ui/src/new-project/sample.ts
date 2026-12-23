import { el } from '../dom';
import { Device, LookLayout, type Look } from './model';

const SECONDARY_ACTION = 'Learn more';

const vars = (look: Look) => {
  const { palette } = look;

  return [
    `--s-page:${palette.page}`,
    `--s-surface:${palette.surface}`,
    `--s-ink:${palette.ink}`,
    `--s-muted:${palette.muted}`,
    `--s-accent:${palette.accent}`,
    `--s-on-accent:${palette.onAccent}`,
    `--s-line:${palette.line}`,
    `--s-spot:${palette.spot}`,
    `--s-display:'${look.display}', serif`,
    `--s-body:'${look.body}', sans-serif`,
    `--s-weight:${look.displayWeight}`,
    `--s-track:${look.displayTracking}`,
    `--s-case:${look.displayCase}`,
    `--s-radius:${look.radius}px`
  ].join(';');
};

const nav = (look: Look) => el('div', { class: 's-nav' }, el('span', { class: 's-brand', text: look.brand }), el('span', { class: 's-links' }, ...look.nav.map((label) => el('span', { text: label }))));

const badge = (look: Look) => (look.layout === LookLayout.Clean ? [el('span', { class: 's-badge' }, el('i'), el('span', { text: look.section }))] : []);

const actions = (look: Look) => el('div', { class: 's-actions' }, el('span', { class: 's-button', text: look.button }), ...(look.layout === LookLayout.Clean ? [el('span', { class: 's-ghost', text: SECONDARY_ACTION })] : []));

const card = (item: Look['items'][number]) => el('div', { class: 's-card' }, el('div', { class: 's-card-title', text: item.title }), el('div', { class: 's-card-line', text: item.line }));

export const sampleOf = (look: Look, device: Device = Device.Card) => {
  const root = el(
    'div',
    { class: `np-sample s-${look.layout} d-${device}` },
    nav(look),
    el('div', { class: 's-hero' }, ...badge(look), el('h3', { class: 's-headline', text: look.headline }), el('p', { class: 's-lede', text: look.lede }), actions(look)),
    el('div', { class: 's-section' }, el('div', { class: 's-sec-title', text: look.section }), el('div', { class: 's-items' }, ...look.items.map(card)))
  );
  root.setAttribute('style', vars(look));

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
