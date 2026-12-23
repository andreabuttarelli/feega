import { el } from '../dom';
import type { State } from './machine';
import { chosenLook } from './machine';
import { sampleOf } from './sample';

const WAITING = 'Starting';
const PERCENT = 100;
const READY = 'Your first page is open in the editor';

export const buildView = (state: State) => {
  const look = chosenLook(state);
  const latest = state.lines.at(-1);
  const line = state.done ? READY : (latest?.text ?? WAITING);
  const details = el('details', { class: 'np-details' }, el('summary', { text: 'Details' }), ...state.lines.map((entry) => el('div', { class: 'np-detail' }, el('span', { class: 'np-detail-text', text: entry.text }), el('span', { class: 'np-detail-note', text: entry.detail }))));
  const progress = el('div', { class: `np-track${state.done ? ' full' : ''}` }, el('i'));
  progress.style.setProperty('--p', `${latest ? Math.round((latest.step / latest.steps) * PERCENT) : 0}%`);

  return el(
    'div',
    { class: 'np-screen' },
    el('div', { class: 'np-wrap building' }, ...(look ? [el('div', { class: 'np-mini' }, sampleOf(look))] : []), el('h1', { class: 'display np-title small', text: `making ${state.options.name}` }), progress, el('div', { class: 'np-now', text: line }), details)
  );
};
