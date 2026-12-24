import { TEMPLATES, TEMPLATE_LABELS, Template } from '../../../../cli/lib/scaffold/templates';
import { el, pill } from '../dom';
import { FRAMEWORK_LABEL } from './defaults';
import { EXAMPLES, PLACEHOLDERS } from './fixtures';
import { canSubmit, type State } from './machine';
import { frameworkFor } from './kinds';
import { AUTOMATIC, Framework, Source, type DetectedAgent, type FrameworkChoice } from './model';

export type AskHandlers = {
  type: (request: string) => void;
  fill: (request: string) => void;
  submit: () => void;
  source: (source: Source) => void;
  link: (link: string) => void;
  toggleOptions: () => void;
  option: (change: { framework?: FrameworkChoice; name?: string }) => void;
  pickFolder: () => void;
  leave: () => void;
  connect: (agent: DetectedAgent) => void;
  useTemplate: (template: Template) => void;
};

const SEND = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>';
const GEAR = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6"/><circle cx="10" cy="5" r="1.5"/><circle cx="6" cy="11" r="1.5"/></svg>';

const PLACEHOLDER_MS = 3600;
const SOURCES: [Source, string][] = [
  [Source.NewLook, 'A new look'],
  [Source.Figma, 'Figma'],
  [Source.Penpot, 'Penpot']
];
const LINK_PLACEHOLDER: Record<Source.Figma | Source.Penpot, string> = { [Source.Figma]: 'Paste a Figma link', [Source.Penpot]: 'Paste a Penpot link' };
const CONNECTABLE = [
  { id: 'claude', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'gemini', label: 'Gemini CLI' }
];
const TEMPLATE_CHOICES = [Template.Landing, Template.Portfolio, Template.Dashboard, Template.Blank];

const field = (className: string, placeholder: string) => {
  const input = el('input', { class: className }) as HTMLInputElement;
  input.placeholder = placeholder;
  input.addEventListener('keydown', (event) => event.stopPropagation());

  return input;
};

const textarea = () => {
  const area = el('textarea', { class: 'np-area' }) as HTMLTextAreaElement;
  area.rows = 3;
  area.addEventListener('keydown', (event) => event.stopPropagation());

  return area;
};

const rotating = (hint: HTMLElement, area: HTMLTextAreaElement) => {
  let at = 0;
  const show = () => {
    hint.textContent = PLACEHOLDERS[at % PLACEHOLDERS.length];
    hint.classList.toggle('hidden', area.value.length > 0);
  };
  show();
  const timer = setInterval(() => {
    if (!hint.isConnected) {
      clearInterval(timer);
      return;
    }
    hint.classList.add('swap');
    setTimeout(() => {
      at += 1;
      show();
      hint.classList.remove('swap');
    }, PLACEHOLDER_MS / 12);
  }, PLACEHOLDER_MS);
  area.addEventListener('input', () => hint.classList.toggle('hidden', area.value.length > 0));
};

const composer = (state: State, on: AskHandlers) => {
  const area = textarea();
  area.value = state.request;
  const hint = el('div', { class: 'np-hint' });
  const send = el('button', { class: 'np-send', html: SEND, title: 'Make it' });
  send.toggleAttribute('disabled', !canSubmit(state));
  send.addEventListener('click', on.submit);
  area.addEventListener('input', () => {
    on.type(area.value);
    send.toggleAttribute('disabled', area.value.trim().length === 0);
  });
  area.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      on.submit();
    }
  });
  rotating(hint, area);
  queueMicrotask(() => area.focus());

  return el('div', { class: 'np-composer' }, el('div', { class: 'np-field' }, hint, area), el('div', { class: 'np-composer-bar' }, el('span', { class: 'np-composer-note', text: 'Enter to start' }), send));
};

const chips = (on: AskHandlers) =>
  el(
    'div',
    { class: 'np-chips' },
    ...EXAMPLES.map((example) => el('button', { class: 'np-chip', text: example.label, on: () => on.fill(example.request) }))
  );

const from = (state: State, on: AskHandlers) => {
  const imported = state.source !== Source.NewLook;
  const link = imported ? field('np-link', LINK_PLACEHOLDER[state.source as Source.Figma | Source.Penpot]) : null;
  link?.addEventListener('input', () => on.link(link.value));

  return el(
    'div',
    { class: 'np-from' },
    el('span', { class: 'np-from-label', text: 'Start from' }),
    el('div', { class: 'np-seg' }, ...SOURCES.map(([source, label]) => el('button', { class: `np-seg-item${source === state.source ? ' on' : ''}`, text: label, on: () => on.source(source) }))),
    ...(link ? [link] : [])
  );
};

const optionsPanel = (state: State, on: AskHandlers) => {
  const name = field('np-input', 'my-project') as HTMLInputElement;
  name.value = state.options.name;
  name.addEventListener('input', () => on.option({ name: name.value }));
  const choices: [FrameworkChoice, string, string][] = [
    [AUTOMATIC, 'Automatic, we pick', state.request.trim() ? FRAMEWORK_LABEL[frameworkFor(state.request)] : ''],
    ...Object.values(Framework).map((framework): [FrameworkChoice, string, string] => [framework, FRAMEWORK_LABEL[framework], ''])
  ];
  const frameworks = el(
    'div',
    { class: 'np-choices' },
    ...choices.map(([choice, label, hint]) => el('button', { class: `np-choice${choice === state.options.framework ? ' on' : ''}`, on: () => on.option({ framework: choice }) }, el('span', { text: label }), ...(hint ? [el('small', { text: hint })] : [])))
  );
  const row = (label: string, ...children: HTMLElement[]) => el('div', { class: 'np-opt' }, el('span', { class: 'np-opt-label', text: label }), ...children);

  return el(
    'div',
    { class: 'np-panel' },
    row('Built with', frameworks),
    row('Name', name),
    row('Folder', el('button', { class: 'np-folder', text: state.options.folder.replace(/^\/Users\/[^/]+/, '~'), on: on.pickFolder })),
    el('button', { class: 'np-link-action', text: 'Start from a template', on: () => on.useTemplate(TEMPLATE_CHOICES[0]) }),
    el('p', { class: 'np-panel-note', text: 'We pick these from your request. Change them any time.' })
  );
};

const edge = (state: State, on: AskHandlers) =>
  el('div', { class: 'np-edge' }, ...(state.optionsOpen ? [optionsPanel(state, on)] : []), el('button', { class: `np-options${state.optionsOpen ? ' on' : ''}`, html: `${GEAR}<span>Options</span>`, on: on.toggleOptions }));

const connectCard = (on: AskHandlers) =>
  el(
    'div',
    { class: 'np-connect' },
    el('div', { class: 'np-connect-title', text: 'Connect an agent to make something new' }),
    el('p', { class: 'np-connect-text', text: 'Feega asks your agent to design and write. Pick the one you use.' }),
    el('div', { class: 'np-connect-row' }, ...CONNECTABLE.map((agent, at) => pill(`Connect ${agent.label}`, at === 0 ? 'np-cta' : 'outline small', () => on.connect(agent)))),
    el('div', { class: 'np-or', text: 'or start from a ready template' }),
    el(
      'div',
      { class: 'np-templates' },
      ...TEMPLATE_CHOICES.map((template) => el('button', { class: 'np-template', on: () => on.useTemplate(template) }, el('span', { class: 'np-template-name', text: TEMPLATE_LABELS[template] }), el('span', { class: 'np-template-note', text: TEMPLATES[template].length ? `${TEMPLATES[template].length} sections` : 'Empty page' })))
    )
  );

export const askView = (state: State, agents: DetectedAgent[] | null, on: AskHandlers) => {
  const needsAgent = agents !== null && agents.length === 0;
  const body = needsAgent ? [connectCard(on)] : [composer(state, on), chips(on), from(state, on)];

  return el(
    'div',
    { class: 'np-screen' },
    el('button', { class: 'np-close', text: 'Cancel', on: on.leave }),
    el('div', { class: 'np-wrap' }, el('h1', { class: 'display np-title', text: 'what do you want to make?' }), ...body),
    ...(needsAgent ? [] : [edge(state, on)])
  );
};
