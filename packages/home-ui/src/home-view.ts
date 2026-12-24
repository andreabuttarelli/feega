import { STACKS, Stack } from '../../../cli/lib/scaffold/stacks';
import { TEMPLATES, TEMPLATE_LABELS, Template } from '../../../cli/lib/scaffold/templates';
import { agoAt } from '../../desktop-ui/src/ago';
import { LOGO_PATHS, type Logo } from '../../desktop-ui/src/logos';
import { el, pill, run, type View } from './dom';
import { FolderEntry, HomeAction, type HomeHost, type HomeModel, type HomeRow, type NewProjectAsk } from './host';
import { mark } from './mark';
import { PIXELS, pixelSvg } from './pixel';
import { splitPresence } from './presence-split';
import { initialOf, positionOf, tintOf } from './project-picture';

export type HomeNav = { newProject: () => void; home: () => void };

export enum HeadActions {
  Shown = 'shown',
  Hidden = 'hidden'
}

export type HomeOptions = { kicker: string; lead: string | null; folder: FolderEntry; actions?: HeadActions };

export type Draft = { stack: Stack; template: Template; name: string; parent: string };

export const emptyDraft = (): Draft => ({ stack: Stack.ReactVite, template: Template.Landing, name: '', parent: '' });

const STAGGER_MS = 50;
const PUSH_NOTE = 'Not online yet';
const OPEN_HINT = 'open a web app folder. feega starts its dev server and opens the editor.';
const OPEN_HINT_SHORT = 'pick a web app on your machine';
const TYPED_HINT = 'type the path of a web app. feega starts its dev server and opens the editor.';
const PATH_PLACEHOLDER = '~/code/my-app';
const HOME_PREFIX = /^(\/(Users|home)\/[^/]+|[A-Za-z]:\\Users\\[^\\]+)/;

export const tidyPath = (dir: string) => dir.replace(HOME_PREFIX, '~');

export const art = (name: string, size: number, extra = '') => el('span', { class: `art ${extra}`.trim(), html: pixelSvg(PIXELS[name], size) });

const ago = (at: number) => agoAt(at, Date.now());

const presenceLine = (line: string) => {
  const { lead, tail } = splitPresence(line);

  return el('div', { class: 'presence-line', title: line }, el('span', { class: 'presence-lead', text: lead }), el('span', { class: 'presence-tail', text: tail }));
};

const presenceBlock = (row: HomeRow) => el('div', { class: `presence${row.active ? ' on' : ''}` }, ...row.lines.map(presenceLine));

const cardLine = (row: HomeRow, fallback: string) => presenceBlock({ ...row, lines: row.lines.slice(0, 1).length ? row.lines.slice(0, 1) : [fallback] });

const initialBlock = (row: HomeRow) => el('span', { class: 'initial', text: initialOf(row.name) });

const shot = (row: HomeRow) => {
  const block = el('div', { class: 'shot' });
  block.dataset.tint = tintOf(row.projectId ?? row.dir ?? row.name);
  block.dataset.testid = 'card-picture';
  if (!row.picture) {
    block.append(initialBlock(row));

    return block;
  }

  const img = document.createElement('img');
  img.src = row.picture.url;
  img.alt = row.name;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.style.objectPosition = positionOf(row.picture.kind);
  img.addEventListener('error', () => img.replaceWith(initialBlock(row)));
  block.append(img);

  return block;
};

const openAccountProject = (host: HomeHost, row: HomeRow) => (row.action === HomeAction.PushToGitHub ? Promise.resolve() : host.openInBrowser(row.projectId ?? ''));

const cornerMenu = (host: HomeHost, row: HomeRow) => {
  const corner = el('div', { class: 'corner-wrap' });
  const toggle = el('button', { class: 'corner', text: '...', title: 'more' });
  toggle.setAttribute('aria-label', 'more');
  toggle.addEventListener('click', () => {
    const open = corner.querySelector('.pop');
    if (open) {
      open.remove();

      return;
    }
    corner.append(el('div', { class: 'pop' }, el('button', { text: 'get a copy', on: () => void host.clone(row.projectId ?? '') })));
  });
  corner.append(toggle);
  corner.addEventListener('click', (event) => event.stopPropagation());

  return corner;
};

const cloneCorner = (host: HomeHost, row: HomeRow) => (row.action === HomeAction.PushToGitHub ? [] : [cornerMenu(host, row)]);

const localCard = (host: HomeHost, row: HomeRow) =>
  el(
    'button',
    { class: 'card pictured', on: run(() => host.open(row.dir ?? '')) },
    shot(row),
    el('div', {}, el('div', { class: 'name', text: row.name }), el('div', { class: 'path', text: tidyPath(row.dir ?? '') }), cardLine(row, `edited ${ago(row.at)}`))
  );

const accountCard = (host: HomeHost, row: HomeRow) => {
  const card = el(
    'div',
    { class: 'card account pictured', role: 'link', on: run(() => openAccountProject(host, row)) },
    shot(row),
    el('div', {}, el('div', { class: 'name', text: row.name }), el('div', { class: 'path', text: 'not on this computer' }), cardLine(row, row.action === HomeAction.PushToGitHub ? PUSH_NOTE : `edited ${ago(row.at)}`)),
    ...cloneCorner(host, row)
  );
  card.tabIndex = 0;
  card.addEventListener('keydown', (event) => {
    if (event.target === card && event.key === 'Enter') {
      void openAccountProject(host, row);
    }
  });

  return card;
};

const homeCard = (host: HomeHost) => (row: HomeRow, index: number) => {
  const card = row.dir ? localCard(host, row) : accountCard(host, row);
  card.style.setProperty('animation-delay', `${(index + 1) * STAGGER_MS}ms`);

  return card;
};

export const logoSvg = (logo: Logo) => `<svg viewBox="0 0 24 24" fill="currentColor"><path d="${LOGO_PATHS[logo]}"/></svg>`;

const newProjectCard = (nav: HomeNav, alone: boolean) =>
  el(
    'button',
    { class: `card open new${alone ? ' wide' : ''}`, on: nav.newProject },
    art('stack', alone ? 10 : 6),
    el('div', {}, el('div', { class: 'name', text: 'new project' }), el('div', { class: 'hint', text: 'pick a starting point. feega sets it up and opens the editor.' }))
  );

const typedField = (placeholder: string, field: string) => {
  const input = el('input', { class: 'text-input' }) as HTMLInputElement;
  input.placeholder = placeholder;
  input.dataset.field = field;
  input.addEventListener('keydown', (event) => event.stopPropagation());

  return input;
};

const nativeOpenCard = (host: HomeHost, alone: boolean) =>
  el(
    'button',
    { class: `card open${alone ? ' wide' : ''}`, on: run(() => host.pickFolder()) },
    art('folder', alone ? 10 : 6),
    el('div', {}, el('div', { class: 'name', text: 'open folder' }), el('div', { class: 'hint', text: alone ? OPEN_HINT : OPEN_HINT_SHORT }))
  );

const typedOpenCard = (host: HomeHost, alone: boolean) => {
  const input = typedField(PATH_PLACEHOLDER, 'open');
  const go = () => input.value.trim() && void host.open(input.value.trim());
  input.addEventListener('keydown', (event) => event.key === 'Enter' && go());

  return el('div', { class: `card open${alone ? ' wide' : ''}` }, art('folder', alone ? 10 : 6), el('div', {}, el('div', { class: 'name', text: 'open folder' }), el('div', { class: 'hint', text: TYPED_HINT }), el('div', { class: 'row-actions' }, input, pill('open', 'primary small', go))));
};

const nativeHead = (host: HomeHost) => [pill('open folder', 'outline', run(() => host.pickFolder()))];

type Entry = {
  openCard: (host: HomeHost, alone: boolean) => HTMLElement;
  head: (host: HomeHost) => HTMLElement[];
  parent: (host: HomeHost, draft: Draft, rerender: () => void) => HTMLElement;
};

const nativeParent = (host: HomeHost, draft: Draft, rerender: () => void) =>
  el('button', { class: 'pill outline small', text: tidyPath(draft.parent), title: draft.parent, on: run(async () => ((draft.parent = (await host.pickParent()) ?? draft.parent), rerender())) });

const typedParent = (_host: HomeHost, draft: Draft) => {
  const input = typedField('', 'parent');
  input.value = draft.parent;
  input.addEventListener('input', () => (draft.parent = input.value));

  return input;
};

const ENTRY: Record<FolderEntry, Entry> = {
  [FolderEntry.Native]: { openCard: nativeOpenCard, head: nativeHead, parent: nativeParent },
  [FolderEntry.Typed]: { openCard: typedOpenCard, head: () => [], parent: typedParent }
};

const heading = (options: HomeOptions, title: string) => [el('p', { class: 'kicker', text: options.kicker }), el('h1', { class: 'display page-title', text: title })];

export const dashboardView = (model: HomeModel, host: HomeHost, nav: HomeNav, options: HomeOptions): View => ({
  key: 'dashboard',
  build: () => {
    const entry = ENTRY[options.folder];
    const alone = model.rows.length === 0;
    const lead = options.lead ? [el('p', { class: 'lead', text: options.lead })] : [];
    const actions = options.actions === HeadActions.Hidden ? [] : [...entry.head(host), pill('new project', 'primary', nav.newProject)];

    return el(
      'div',
      { class: 'dash' },
      el('div', { class: 'dash-head' }, el('div', {}, ...heading(options, 'projects'), ...lead), ...(actions.length ? [el('div', { class: 'actions' }, ...actions)] : [])),
      el('div', { class: 'grid' }, el('div', { class: 'starts' }, newProjectCard(nav, alone), entry.openCard(host, alone)), ...model.rows.map(homeCard(host)))
    );
  }
});

const STACK_LOGO: Record<Stack, Logo> = {
  [Stack.ReactVite]: 'React',
  [Stack.Next]: 'Next',
  [Stack.SvelteKit]: 'Svelte',
  [Stack.VueVite]: 'Vue',
  [Stack.Astro]: 'Astro',
  [Stack.Nuxt]: 'Nuxt'
};

const choiceRow = <T extends string>(options: [T, string][], current: T, choose: (value: T) => void, logos: Partial<Record<T, Logo>> = {}) =>
  el(
    'div',
    { class: 'choices' },
    ...options.map(([value, label]) => {
      const logo = logos[value];
      const html = logo ? `${logoSvg(logo)}<span>${label}</span>` : `<span>${label}</span>`;

      return el('button', { class: `choice${value === current ? ' on' : ''}`, html, on: () => choose(value) });
    })
  );

const templateHint = (template: Template) => (TEMPLATES[template].length ? `${TEMPLATES[template].length} library sections` : 'an empty page');

const field = (title: string, ...children: HTMLElement[]) => el('div', { class: 'field' }, el('div', { class: 'title', text: title }), ...children);

export const newProjectView = (model: HomeModel, host: HomeHost, nav: HomeNav, options: HomeOptions, draft: Draft, rerender: () => void): View => ({
  key: 'new-project',
  build: () => {
    draft.parent = draft.parent || model.documents;
    const name = el('input', { class: 'text-input' }) as HTMLInputElement;
    name.placeholder = 'my-site';
    name.value = draft.name;
    name.addEventListener('input', () => (draft.name = name.value));
    name.addEventListener('keydown', (event) => event.stopPropagation());
    const create = () => {
      if (!draft.name.trim()) {
        name.focus();
        return;
      }
      const ask: NewProjectAsk = { parent: draft.parent, name: draft.name, stack: draft.stack, template: draft.template };
      void host.create(ask).then(nav.home);
    };
    const frameworks = choiceRow(Object.values(Stack).map((stack): [Stack, string] => [stack, STACKS[stack].label]), draft.stack, (stack) => ((draft.stack = stack), rerender()), STACK_LOGO);
    const templates = choiceRow(Object.values(Template).map((template): [Template, string] => [template, TEMPLATE_LABELS[template]]), draft.template, (template) => ((draft.template = template), rerender()));
    const folder = ENTRY[options.folder].parent(host, draft, rerender);

    return el(
      'div',
      { class: 'dash' },
      el('div', { class: 'dash-head' }, el('div', {}, ...heading(options, 'new project')), pill('cancel', 'outline', nav.home)),
      el('div', { class: 'panel form' }, field('framework', frameworks), field('template', templates, el('div', { class: 'desc', text: templateHint(draft.template) })), field('name', name), field('folder', folder), el('div', { class: 'actions' }, pill('create project', 'primary', create)))
    );
  },
  patch: () => undefined
});
