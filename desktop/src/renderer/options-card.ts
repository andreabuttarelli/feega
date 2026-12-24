import { el } from '../../../packages/home-ui/src/dom';
import { FRAMEWORK_LABEL } from '../../../packages/home-ui/src/new-project/defaults';
import type { Flow } from '../../../packages/home-ui/src/new-project/flow';
import { AUTOMATIC, Framework, type FrameworkChoice } from '../../../packages/home-ui/src/new-project/model';

const HOME_PATH = /^\/Users\/[^/]+/;
const AUTOMATIC_LABEL = 'automatic';
const NAME_PLACEHOLDER = 'my-project';

const CHOICES: [FrameworkChoice, string][] = [[AUTOMATIC, AUTOMATIC_LABEL], ...Object.values(Framework).map((framework): [FrameworkChoice, string] => [framework, FRAMEWORK_LABEL[framework]])];

const row = (label: string, ...children: HTMLElement[]) => el('div', { class: 'opt-row' }, el('span', { class: 'opt-label', text: label }), el('div', { class: 'opt-body' }, ...children));

const rowsOf = (flow: Flow) => {
  const { options } = flow.state();
  const frameworks = CHOICES.map(([choice, label]) => el('button', { class: `opt-chip${choice === options.framework ? ' on' : ''}`, text: label, on: () => flow.options.set({ framework: choice }) }));
  const name = el('input', { class: 'opt-name' }) as HTMLInputElement;
  name.placeholder = NAME_PLACEHOLDER;
  name.value = options.name;
  name.addEventListener('change', () => flow.options.set({ name: name.value.trim() || NAME_PLACEHOLDER }));
  name.addEventListener('keydown', (event) => event.stopPropagation());
  const folder = el('button', { class: 'opt-chip', text: options.folder.replace(HOME_PATH, '~'), on: flow.options.pickFolder });

  return [row('built with', ...frameworks), row('name', name), row('folder', folder)];
};

export const optionsCard = (flow: Flow) => {
  const card = el('div', { class: 'opt-card' });
  const draw = () => card.replaceChildren(...rowsOf(flow));
  draw();
  flow.watch(() => card.isConnected && draw());

  return card;
};
