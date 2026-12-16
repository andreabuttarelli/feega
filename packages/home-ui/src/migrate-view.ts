import { el, pill, type View } from './dom';
import { mark } from './mark';
import { MigrateState, type MigrateProgress } from './host';
import { Fidelity, PageStatus, migrateModel, type MigrateModel, type Page } from './migrate-progress';

export type MigrateShown = MigrateProgress & { name: string };

export type MigrateActions = { open: () => void; retry: () => void };

type StateLook = { title: (name: string) => string; action: (actions: MigrateActions) => HTMLElement[] };

const FULL = 100;
const MARK_SIZE = 40;
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

const STATES: Record<MigrateState, StateLook> = {
  [MigrateState.Running]: { title: (name) => `Moving ${name}`, action: () => [] },
  [MigrateState.Done]: { title: (name) => `${name} is ready`, action: (actions) => [pill('Open project', 'primary', actions.open)] },
  [MigrateState.Failed]: { title: (name) => `Could not move ${name}`, action: (actions) => [pill('Try again', 'primary', actions.retry)] }
};

const PAGE_MARK: Record<PageStatus, string> = { [PageStatus.Done]: CHECK, [PageStatus.Working]: '' };

const settled = (page: Page, state: MigrateState): Page => (state === MigrateState.Done ? { ...page, status: PageStatus.Done } : page);

const pageRow = (page: Page) => el('li', { class: `page-row ${page.status}` }, el('span', { class: 'mark', html: PAGE_MARK[page.status] }), el('span', { class: 'page-path', text: page.path }));

const percentOf = (state: MigrateState, model: MigrateModel) => (state === MigrateState.Done ? FULL : model.percent);

const meter = (percent: number) => {
  const fill = el('span');
  fill.style.width = `${percent}%`;

  return el('div', { class: 'meter', role: 'progressbar' }, fill);
};

const FIDELITY_TEXT: Record<Fidelity, (lowest: number) => string> = {
  [Fidelity.NearIdentical]: (lowest) => `Near-identical to the original. Lowest match ${lowest} (SSIM).`,
  [Fidelity.Differs]: (lowest) => `Differs from the original. Lowest match ${lowest} (SSIM).`
};

const summary = (state: MigrateState, model: MigrateModel, reason: string) => {
  if (state === MigrateState.Failed) {
    return [el('p', { class: 'fidelity', text: reason })];
  }
  if (state !== MigrateState.Done || !model.fidelity) {
    return [];
  }

  return [el('p', { class: 'fidelity', text: FIDELITY_TEXT[model.fidelity.kind](model.fidelity.lowest) })];
};

export const migrateProgressView = (shown: MigrateShown, actions: MigrateActions): View => ({
  key: `migrate-${shown.state}-${shown.lines.length}`,
  build: () => {
    const model = migrateModel(shown.lines);
    const look = STATES[shown.state];

    return el(
      'div',
      { class: 'dash' },
      el(
        'div',
        { class: 'migrate-page' },
        el('span', { class: 'migrate-logo', html: mark(MARK_SIZE) }),
        el('h1', { class: 'display migrate-title', text: look.title(shown.name) }),
        meter(percentOf(shown.state, model)),
        el('ul', { class: 'page-list' }, ...model.pages.map((page) => pageRow(settled(page, shown.state)))),
        ...summary(shown.state, model, shown.reason),
        el('div', { class: 'actions' }, ...look.action(actions))
      )
    );
  }
});
