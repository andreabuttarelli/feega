import { applyChrome } from './chrome';
import { el, pill } from './dom';
import { FolderEntry, MigrateState, type HomeHost, type HomeModel } from './host';
import { migrateProgressView } from './migrate-view';
import { art, dashboardView, emptyDraft, migrateView, newProjectView } from './home-view';
import { mark } from './mark';
import { webHost, type Route } from './web-host';

const LEAD = 'Feega edits your web app visually and writes the changes to your code.';

enum Screen {
  Home = 'home',
  NewProject = 'new-project',
  Migrate = 'migrate',
  Busy = 'busy',
  Migrated = 'migrated',
  Failed = 'failed'
}

type Shown = { screen: Screen; name: string; reason: string; lines: string[] };

const VISIBLE_LINES = 6;
const WAIT_LABEL = 'setting it up and opening the editor';

export type Transport = {
  load: () => Promise<HomeModel>;
  post: (route: Route, body: unknown) => Promise<unknown>;
  reload: () => void;
  pick?: () => Promise<string | null>;
};

export function mountHome({ load, post, reload, pick }: Transport) {
  const bar = document.getElementById('bar') as HTMLElement;
  const main = document.getElementById('main') as HTMLElement;
  const draft = emptyDraft();
  let model: HomeModel = { rows: [], documents: '' };
  let shown: Shown = { screen: Screen.Home, name: '', reason: '', lines: [] };

  const show = (next: Partial<Shown>) => {
    shown = { ...shown, ...next };
    render();
  };

  let migrating = false;
  const plain = webHost({
    post,
    pick,
    busy: (name) => show({ screen: Screen.Busy, name, lines: [] }),
    progress: (lines) => show({ lines }),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    done: (lines) => show({ screen: Screen.Migrated, lines }),
    failed: (name, reason) => show({ screen: Screen.Failed, name, reason }),
    reload
  });
  const host: HomeHost = {
    ...plain,
    migrate: async (ask) => {
      migrating = true;
      await plain.migrate(ask);
    }
  };
  applyChrome(document.documentElement.style, host);

  const leave = (screen: Screen) => () => {
    migrating = false;
    show({ screen });
  };
  const nav = { newProject: leave(Screen.NewProject), migrate: () => show({ screen: Screen.Migrate }), home: leave(Screen.Home) };
  const options = { kicker: 'feega', lead: LEAD, folder: pick ? FolderEntry.Native : FolderEntry.Typed };

  const rerender = () => render();

  const migrateScreen = (state: MigrateState) => () => migrateProgressView({ name: shown.name, state, lines: shown.lines, reason: shown.reason }, { open: reload, retry: () => show({ screen: Screen.Migrate }) }).build();

  const busyView = () => (migrating ? migrateScreen(MigrateState.Running)() : plainBusyView());

  const plainBusyView = () => el('div', { class: 'screen' }, art('start', 8, 'float'), el('h1', { class: 'display load-name', text: shown.name }), el('div', { class: 'track' }), ...shown.lines.slice(-VISIBLE_LINES, -1).map((line) => el('div', { class: 'line sub', text: line })), el('div', { class: 'line', text: shown.lines.at(-1) ?? WAIT_LABEL }));

  const failedView = () => (migrating ? migrateScreen(MigrateState.Failed)() : plainFailedView());

  const plainFailedView = () =>
    el(
      'div',
      { class: 'screen' },
      art('help', 8),
      el('div', { class: 'err-title' }, el('span', { class: 'dot failed' }), el('span', { text: `could not open ${shown.name}` })),
      el('p', { class: 'err-msg', text: shown.reason }),
      el('div', { class: 'actions' }, pill('back', 'primary', nav.home))
    );

  const SCREENS: Record<Screen, () => HTMLElement> = {
    [Screen.Home]: () => dashboardView(model, host, nav, options).build(),
    [Screen.NewProject]: () => newProjectView(model, host, nav, options, draft, rerender).build(),
    [Screen.Migrate]: () => migrateView(model, host, nav, options, draft, rerender).build(),
    [Screen.Busy]: busyView,
    [Screen.Migrated]: migrateScreen(MigrateState.Done),
    [Screen.Failed]: failedView
  };

  function render() {
    bar.replaceChildren(el('button', { class: 'home on', html: mark(), title: 'projects', on: nav.home }), el('span', { class: 'grow' }));
    main.replaceChildren(SCREENS[shown.screen]());
  }

  void load().then((loaded) => {
    model = loaded;
    render();
  });
}
