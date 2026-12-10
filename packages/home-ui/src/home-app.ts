import { applyChrome } from './chrome';
import { el, pill } from './dom';
import { FolderEntry, type HomeModel } from './host';
import { art, dashboardView, emptyDraft, newProjectView } from './home-view';
import { mark } from './mark';
import { webHost } from './web-host';

const LEAD = 'Feega edits your web app visually and writes the changes to your code.';

enum Screen {
  Home = 'home',
  NewProject = 'new-project',
  Busy = 'busy',
  Failed = 'failed'
}

type Shown = { screen: Screen; name: string; reason: string };

export type Transport = {
  load: () => Promise<HomeModel>;
  post: (route: 'open' | 'create', body: unknown) => Promise<unknown>;
  reload: () => void;
  pick?: () => Promise<string | null>;
};

export function mountHome({ load, post, reload, pick }: Transport) {
  const bar = document.getElementById('bar') as HTMLElement;
  const main = document.getElementById('main') as HTMLElement;
  const draft = emptyDraft();
  let model: HomeModel = { rows: [], documents: '' };
  let shown: Shown = { screen: Screen.Home, name: '', reason: '' };

  const show = (next: Partial<Shown>) => {
    shown = { ...shown, ...next };
    render();
  };

  const host = webHost({
    post,
    pick,
    busy: (name) => show({ screen: Screen.Busy, name }),
    failed: (name, reason) => show({ screen: Screen.Failed, name, reason }),
    reload
  });
  applyChrome(document.documentElement.style, host);

  const nav = { newProject: () => show({ screen: Screen.NewProject }), home: () => show({ screen: Screen.Home }) };
  const options = { kicker: 'feega', lead: LEAD, folder: pick ? FolderEntry.Native : FolderEntry.Typed };

  const rerender = () => render();

  const busyView = () => el('div', { class: 'screen' }, art('start', 8, 'float'), el('h1', { class: 'display load-name', text: shown.name }), el('div', { class: 'track' }), el('div', { class: 'line', text: 'setting it up and opening the editor' }));

  const failedView = () =>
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
    [Screen.Busy]: busyView,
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
