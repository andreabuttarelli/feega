import { el } from '../dom';
import { type Look } from './model';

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
    `--s-display:'${look.display}', serif`,
    `--s-body:'${look.body}', sans-serif`,
    `--s-weight:${look.displayWeight}`,
    `--s-track:${look.displayTracking}`,
    `--s-case:${look.displayCase}`,
    `--s-radius:${look.radius}px`
  ].join(';');
};

const nav = (look: Look) => el('div', { class: 's-nav' }, el('span', { class: 's-brand', text: look.brand }), el('span', { class: 's-links' }, el('i'), el('i'), el('i')));

const card = (look: Look) => el('div', { class: 's-card' }, el('div', { class: 's-card-title', text: look.cardTitle }), el('div', { class: 's-card-line', text: look.cardLine }));

export const sampleOf = (look: Look) => {
  const root = el('div', { class: `np-sample s-${look.layout}` }, nav(look), el('h3', { class: 's-headline', text: look.headline }), el('div', { class: 's-row' }, el('span', { class: 's-button', text: look.button }), card(look)));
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
