import { el, pill } from '../dom';
import type { State } from './machine';
import { chosenLook } from './machine';
import { BuildFailure } from './model';
import { sampleOf } from './sample';

const WAITING = 'Starting';
const PERCENT = 100;
const READY = 'Your first page is open in the editor';

export type BuildHandlers = { retry: () => void; looks: () => void; rename: () => void };

enum Next {
  Retry = 'Try again',
  Looks = 'Choose another look',
  Rename = 'Change the name or folder'
}

const FAILURE: Record<BuildFailure, { text: string; next: Next[] }> = {
  [BuildFailure.FolderExists]: { text: 'A folder with this name is already there. Nothing was changed.', next: [Next.Rename] },
  [BuildFailure.ScaffoldFailed]: { text: 'The project could not be set up, often because the connection dropped. Nothing was kept.', next: [Next.Retry, Next.Rename] },
  [BuildFailure.AgentGone]: { text: 'Your agent is not available. Open it, then try again.', next: [Next.Retry, Next.Looks] },
  [BuildFailure.Timeout]: { text: 'This took too long. Nothing was kept.', next: [Next.Retry, Next.Looks] },
  [BuildFailure.Cancelled]: { text: 'Stopped. Nothing was kept.', next: [Next.Retry, Next.Looks] }
};

const failed = (reason: BuildFailure, on: BuildHandlers) => {
  const run: Record<Next, () => void> = { [Next.Retry]: on.retry, [Next.Looks]: on.looks, [Next.Rename]: on.rename };

  return el('div', { class: 'np-failed' }, el('div', { class: 'np-now', text: FAILURE[reason].text }), el('div', { class: 'np-failed-actions' }, ...FAILURE[reason].next.map((next, index) => pill(next, index === 0 ? 'np-cta' : 'outline', run[next]))));
};

export const buildView = (state: State, on: BuildHandlers) => {
  const look = chosenLook(state);
  const latest = state.lines.at(-1);
  const line = state.done ? READY : (latest?.text ?? WAITING);
  const details = el('details', { class: 'np-details' }, el('summary', { text: 'Details' }), ...state.lines.map((entry) => el('div', { class: 'np-detail' }, el('span', { class: 'np-detail-text', text: entry.text }), el('span', { class: 'np-detail-note', text: entry.detail }))));
  const progress = el('div', { class: `np-track${state.done ? ' full' : ''}` }, el('i'));
  progress.style.setProperty('--p', `${latest ? Math.round((latest.step / latest.steps) * PERCENT) : 0}%`);
  const title = state.failure ? `could not make ${state.options.name}` : `making ${state.options.name}`;
  const status = state.failure ? failed(state.failure, on) : el('div', { class: 'np-now', text: line });

  return el('div', { class: 'np-screen' }, el('div', { class: `np-wrap building${state.failure ? ' stuck' : ''}` }, ...(look ? [el('div', { class: 'np-mini' }, sampleOf(look))] : []), el('h1', { class: 'display np-title small', text: title }), ...(state.failure ? [] : [progress]), status, details));
};
