import { EXIT_EVENT, type DevExit } from './dev-exit';
import { CLOUD_API } from './api-paths';
import { byId, clickedIn, shellHost, shellRoot } from './root';
import { pixelSvg as slideSvg } from '@feega/pixel-icons/pixel';
import { Layout, layoutOf } from './phone';
import { SLIDES, type Slide } from '../../../../inspect/src/webview/onboarding-slides';
import { SUPPORT_ITEMS, type SupportEntry, type SupportItem } from '../../../../inspect/src/support';
import { el, pill, type View } from '../../../../desktop/src/renderer/dom';
import { PIXELS, pixelSvg } from '../../../../desktop/src/renderer/pixel';
import { ago, mark } from './brand';
import { cloudSlides, finishOnboarding, onboarded } from './onboarding';
import { readRecents, recentsAfter, writeRecents } from './recents';
import { deepLinkOf } from './deeplink';
import { refetchOnFocus, branchChoices, branchesMatching, byUpdate, enterBranch, openTarget, repoOf, reposMatching } from './picker';

type Account = { signIn: SignIn; login?: string; avatar?: string; installUrl?: string };
type Refusal = { error: string; installUrl: string };
type Access = { repos: Repo[]; needsInstall: boolean; installUrl: string };
type Repo = { name: string; private: boolean; branch: string; updated?: string };
type Chosen = { name: string; branch: string };
type Recent = { repo: string; ref: string; at: number };
type Link = { room: string };
type Cloud = { open: (input: string, link?: Link) => void; prefetch: (input: string) => void; account?: Account };

enum SignIn {
  Unavailable = 'unavailable',
  SignedOut = 'signed-out',
  SignedIn = 'signed-in'
}

enum Route {
  Landing = 'landing',
  Onboarding = 'onboarding',
  Home = 'home',
  Picker = 'picker',
  Branch = 'branch',
  Project = 'project'
}

enum Phase {
  Ready = 'ready',
  Failed = 'failed',
  Exited = 'exited'
}

const PHASE_EVENT = 'feega-phase';
const EXIT_TITLE = 'dev server stopped';
const ACCESS_EVENT = 'feega-access';
const GIVE_ACCESS = 'Give Feega access to your repos';
const SIGN_IN_URL = CLOUD_API.signIn;
const DOCS_URL = 'https://docs.feega.app';
const HERO_PIXEL = 6;
const STAGGER_MS = 50;
const KICKER = 'feega cloud';
const GITHUB_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.88.87 2.34.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.66 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z"/></svg>';

const OPEN_HINT = 'open a GitHub repository. feega installs it in a browser VM and opens the editor.';
const OPEN_HINT_SHORT = 'pick a repository on GitHub';
const LANDING_BODY = 'Edit any web app from a GitHub repo, right in the browser. Every change becomes a patch or a pull request.';
const DEFAULT_BRANCH = 'default branch';
const GUEST_HINT = 'public repositories only. sign in with GitHub to open private ones and open pull requests.';
const NO_OAUTH_HINT = 'GitHub sign-in is not set up on this server. public repositories still open.';

const cloud = () => (window as unknown as { feegaCloud: Cloud }).feegaCloud;
const bar = byId('bar');
const main = byId('main');
const project = byId('project');
const tools = byId('project-tools');
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

const unstored = { getItem: () => null, setItem: () => undefined };
const store = storage ?? unstored;

let account: Account = { signIn: SignIn.Unavailable };
let route = Route.Landing;
let guest = false;
let slide = 0;
let phase = '';
let opened: Recent | null = null;
let repos: Repo[] | null = null;
let installUrl = '';
let needsInstall = false;
let refused: Refusal | null = null;
let query = '';
let chosen: Chosen | null = null;
let branches: string[] = [];
let branch = '';
let menuOpen = false;
let toolsOpen = false;
let shownKey = '';
const ticked = new Set<SupportItem>();
const slides: Slide[] = cloudSlides(SLIDES);

const signedIn = () => account.signIn === SignIn.SignedIn;

const art = (name: string, size: number, extra = '') => el('span', { class: `art ${extra}`.trim(), html: pixelSvg(PIXELS[name], size) });

const link = (url: string) => () => window.open(url, '_blank', 'noopener');

const go = (next: Route) => {
  route = next;
  menuOpen = false;
  render();
};

const signIn = () => window.location.assign(SIGN_IN_URL);

const signInPill = (kind: string) => {
  const button = pill('sign in with GitHub', kind, signIn);
  button.insertAdjacentHTML('afterbegin', GITHUB_ICON);
  button.classList.add('with-icon');
  return button;
};

const firstRoute = () => (onboarded(store) ? Route.Home : Route.Onboarding);

const landingView = (): View => ({
  key: 'landing',
  build: () => {
    const actions = account.signIn === SignIn.Unavailable ? [pill('continue without GitHub', 'primary', continueAsGuest)] : [signInPill('primary'), pill('continue without GitHub', 'outline', continueAsGuest)];
    const note = account.signIn === SignIn.Unavailable ? [el('p', { class: 'onb-more', text: NO_OAUTH_HINT })] : [];
    return el('div', { class: 'screen' }, el('div', { class: 'onb-hero', html: mark(72) }), el('p', { class: 'kicker', text: KICKER }), el('h1', { class: 'display page-title', text: 'design in your codebase' }), el('p', { class: 'onb-body', text: LANDING_BODY }), el('div', { class: 'actions' }, ...actions), ...note);
  }
});

function continueAsGuest() {
  guest = true;
  go(firstRoute());
}

const leaveOnboarding = () => {
  slide = 0;
  finishOnboarding(store);
  go(Route.Home);
};

const signInBody = () => {
  if (signedIn()) {
    return [el('p', { class: 'onb-signed', text: `Signed in as ${account.login}` })];
  }
  if (account.signIn === SignIn.Unavailable) {
    return [el('p', { class: 'onb-more', text: NO_OAUTH_HINT })];
  }
  return [signInPill('primary small'), pill('maybe later', 'ghost small', () => step(slide + 1))];
};

const act = (item: SupportEntry) => {
  ticked.add(item.id);
  if (item.url) {
    link(item.url)();
  }
  if (item.text) {
    void navigator.clipboard?.writeText(item.text).catch(() => undefined);
  }
  render();
};

const supportBody = () => [
  el('ul', { class: 'onb-support' }, ...SUPPORT_ITEMS.map((item) => el('li', {}, el('button', { class: `onb-item${ticked.has(item.id) ? ' ticked' : ''}`, on: () => act(item) }, el('span', { text: item.label }), el('span', { class: 'onb-karma', text: ticked.has(item.id) ? '✓' : `+${item.karma}` }))))),
  pill('Start designing', 'primary', leaveOnboarding)
];

const STEP_BODIES: Record<string, () => HTMLElement[]> = {
  welcome: () => [],
  sign_in: signInBody,
  support: supportBody
};

function step(to: number) {
  slide = to;
  render();
}

const onboardingFoot = () => {
  const last = slides.length - 1;
  const dots = el('div', { class: 'onb-dots' }, ...slides.map((_, at) => el('span', { class: `onb-dot${at === slide ? ' on' : ''}` })));
  const back = pill('back', 'ghost small', () => step(slide - 1));
  back.toggleAttribute('disabled', slide === 0);
  const next = slide === last ? [] : [pill('next', 'ghost small strong', () => step(slide + 1))];
  return el('footer', { class: 'onb-foot' }, pill('skip', 'ghost small', leaveOnboarding), dots, el('div', { class: 'onb-steps' }, back, ...next));
};

const onboardingView = (): View => ({
  key: `onboarding:${slide}:${account.signIn}:${ticked.size}`,
  build: () => {
    const current = slides[slide];
    const more = current.more ? [el('p', { class: 'onb-more', text: current.more })] : [];
    return el('div', { class: 'screen onb' }, el('div', { class: 'onb-card' }, el('div', { class: 'onb-hero', html: slideSvg(current.icon, HERO_PIXEL) }), el('h1', { class: 'display onb-title', text: current.title }), el('p', { class: 'onb-body', text: current.body }), ...more, el('div', { class: 'onb-extra' }, ...STEP_BODIES[current.step]()), onboardingFoot()));
  }
});

const openRepo = (target: string, link?: Link) => {
  const { repo, ref } = repoOf(target);
  writeRecents(store, recentsAfter(readRecents(store), { repo, ref }, Date.now()));
  opened = { repo, ref, at: Date.now() };
  phase = '';
  cloud().open(target, link);
  go(Route.Project);
};

const staggered = (card: HTMLElement, index: number) => {
  card.style.setProperty('animation-delay', `${(index + 1) * STAGGER_MS}ms`);
  return card;
};

const shortName = (repo: string) => repo.split('/').pop() ?? repo;

const recentCard = (recent: Recent, index: number) =>
  staggered(
    el(
      'button',
      { class: 'card', on: () => openRepo(recent.ref ? `${recent.repo}@${recent.ref}` : recent.repo) },
      el('div', {}, el('div', { class: 'name', text: shortName(recent.repo) }), el('div', { class: 'path', text: recent.repo })),
      el('div', { class: 'meta' }, el('span', { class: 'badge', html: `${GITHUB_ICON}<span>${recent.ref || 'default branch'}</span>` }), el('span', { text: ago(recent.at) }))
    ),
    index
  );

const openCard = (alone: boolean) =>
  el(
    'button',
    { class: `card open${alone ? ' wide' : ''}`, on: () => go(Route.Picker) },
    art('folder', alone ? 10 : 6),
    el('div', {}, el('div', { class: 'name', text: 'open repo' }), el('div', { class: 'hint', text: alone ? OPEN_HINT : OPEN_HINT_SHORT }))
  );

const dashHead = (title: string, ...actions: HTMLElement[]) => el('div', { class: 'dash-head' }, el('div', {}, el('p', { class: 'kicker', text: KICKER }), el('h1', { class: 'display page-title', text: title })), el('div', { class: 'actions' }, ...actions));

const dashboardView = (): View => {
  const recents: Recent[] = readRecents(store);
  return {
    key: `dashboard:${recents.length}`,
    build: () => el('div', { class: 'dash' }, dashHead('projects', pill('open repo', 'primary', () => go(Route.Picker))), el('div', { class: 'grid' }, el('div', { class: 'starts' }, openCard(recents.length === 0)), ...recents.map(recentCard)))
  };
};

async function loadRepos() {
  const response = await fetch(CLOUD_API.access);
  const access: Access = response.ok ? await response.json() : { repos: [], needsInstall: false, installUrl: '' };
  repos = access.repos;
  installUrl = access.installUrl;
  needsInstall = access.needsInstall;
  render();
}

const accessField = () => (needsInstall && installUrl ? [el('div', { class: 'field' }, el('div', { class: 'title', text: GIVE_ACCESS }), el('div', { class: 'desc', text: 'Feega sees only the repositories you pick on GitHub.' }), el('div', { class: 'choices' }, pill('give access', 'primary small', link(installUrl))))] : []);

async function choose(name: string, defaultBranch: string, ref = '') {
  chosen = { name, branch: defaultBranch };
  branchQuery = '';
  branch = ref || defaultBranch;
  branches = branchChoices(ref ? [ref] : [], defaultBranch);
  cloud().prefetch(openTarget(name, branch, defaultBranch));
  go(Route.Branch);

  const response = await fetch(`${CLOUD_API.branches}?repo=${encodeURIComponent(name)}`);
  if (!response.ok || chosen?.name !== name) {
    return;
  }

  branches = branchChoices(await response.json(), defaultBranch);
  render();
}

const repoRow = (repo: Repo, index: number) => {
  const [owner] = repo.name.split('/');
  const updated = repo.updated ? ago(Date.parse(repo.updated)) : '';
  const badge = repo.private ? [el('span', { class: 'badge', text: 'private' })] : [];
  return staggered(el('button', { class: 'repo-row', on: () => void choose(repo.name, repo.branch) }, el('span', { class: 'name', text: shortName(repo.name) }), el('span', { class: 'owner', text: owner }), ...badge, el('span', { class: 'when', text: updated })), index);
};

const branchRow = (name: string) => el('button', { class: `repo-row branch${name === branch ? ' on' : ''}`, on: () => ((branch = name), patchBranches()) }, el('span', { class: 'name', text: name || DEFAULT_BRANCH }), el('span', { class: 'when', text: name && name === chosen?.branch ? DEFAULT_BRANCH : '' }));

let branchQuery = '';

const branchList = () => {
  const matches = branchesMatching(branches, branchQuery);
  const names = chosen?.branch || branchQuery.trim() ? matches : ['', ...matches];
  if (!names.length) {
    return el('div', { class: 'repo-list branches' }, el('div', { class: 'line', text: 'no branch matches' }));
  }
  return el('div', { class: 'repo-list branches' }, ...names.map(branchRow));
};

const branchSearch = (confirm: () => void) => {
  const input = textInput('search branches', branchQuery, (next) => {
    branchQuery = next;
    patchBranches();
  }, () => {
    const picked = enterBranch(branchesMatching(branches, branchQuery), branch);
    if (picked === undefined) {
      return;
    }
    branch = picked;
    confirm();
  });
  input.classList.add('search');
  return input;
};

function patchBranches() {
  main.querySelector('.repo-list.branches')?.replaceWith(branchList());
}

const branchView = (): View => ({
  key: `branch:${chosen?.name}:${branches.length}`,
  build: () => {
    const repo = chosen as Chosen;
    const confirm = () => openRepo(openTarget(repo.name, branch, repo.branch));
    return el('div', { class: 'dash' }, dashHead(shortName(repo.name), pill('back', 'outline', () => go(Route.Picker)), pill('open repo', 'primary', confirm)), el('p', { class: 'path', text: repo.name }), el('div', { class: 'picker-search' }, branchSearch(confirm)), branchList());
  }
});

const textInput = (placeholder: string, value: string, change: (next: string) => void, submit: () => void) => {
  const input = el('input', { class: 'text-input' }) as HTMLInputElement;
  input.placeholder = placeholder;
  input.value = value;
  input.addEventListener('input', () => change(input.value));
  input.addEventListener('keydown', (event) => event.key === 'Enter' && submit());
  return input;
};

let typed = '';

const typedField = () => {
  const open = () => {
    if (!typed.trim()) {
      return;
    }

    const { repo, ref } = repoOf(typed);
    void choose(repo, '', ref);
  };
  return el('div', { class: 'field' }, el('div', { class: 'title', text: 'owner/repo or a GitHub URL' }), el('div', { class: 'choices' }, textInput('SafdarJamal/vite-template-react', typed, (next) => (typed = next), open), pill('open', 'outline small', open)), ...(signedIn() ? [] : [el('div', { class: 'desc', text: GUEST_HINT })]));
};

const searchInput = () => {
  const input = textInput('search your repositories', query, (next) => {
    query = next;
    patchRepoGrid();
  }, () => undefined);
  input.classList.add('search');
  return input;
};

const addAccess = () => (installUrl ? [pill('add repos or orgs', 'outline small', link(installUrl))] : []);

const repoGrid = () => {
  if (repos === null) {
    return el('div', { class: 'repo-list repos' }, el('div', { class: 'line', text: 'loading your repositories' }));
  }
  return el('div', { class: 'repo-list repos' }, ...byUpdate(reposMatching(repos, query)).map(repoRow));
};

function patchRepoGrid() {
  main.querySelector('.repo-list.repos')?.replaceWith(repoGrid());
}

const pickerView = (): View => ({
  key: `picker:${repos?.length ?? -1}:${installUrl}:${needsInstall}`,
  build: () => {
    if (signedIn() && repos === null) {
      void loadRepos();
    }
    const listed = signedIn() ? [el('div', { class: 'picker-search' }, searchInput(), ...addAccess()), repoGrid()] : [];
    return el('div', { class: 'dash' }, dashHead('open repo', pill('cancel', 'outline', () => go(Route.Home))), el('div', { class: 'panel form' }, ...accessField(), typedField()), ...listed);
  }
});

const failed = () => phase === Phase.Failed;
const exited = () => phase === Phase.Exited;
let lastExit: DevExit | null = null;

const exitView = (name: string) =>
  el('div', { class: 'screen' }, art('help', 8), el('div', { class: 'err-title' }, el('span', { class: 'dot failed' }), el('span', { text: `${EXIT_TITLE} (exit ${lastExit?.code})` })), el('h1', { class: 'display load-name', text: name }), el('pre', { class: 'err-msg', text: lastExit?.tail ?? '' }), el('div', { class: 'actions' }, pill('restart', 'primary', () => window.location.reload())));

const loadingView = (): View => ({
  key: `loading:${opened?.repo}:${failed()}:${exited()}`,
  build: () => {
    const name = shortName(opened?.repo ?? '');
    if (exited()) {
      return exitView(name);
    }
    if (failed()) {
      const log = el('details', {}, el('summary', { text: 'show log' }), el('pre', { text: byId('log')?.textContent ?? '' }));
      const why = refused ? [el('p', { class: 'err-msg', text: refused.error })] : [];
      const grant = refused ? [pill('give access', 'primary', link(refused.installUrl))] : [];
      return el('div', { class: 'screen' }, art('help', 8), el('div', { class: 'err-title' }, el('span', { class: 'dot failed' }), el('span', { text: 'could not start' })), el('h1', { class: 'display load-name', text: name }), ...why, el('div', { class: 'actions' }, ...grant, pill('back to projects', refused ? 'outline' : 'primary', () => window.location.reload())), log);
    }
    return el('div', { class: 'screen' }, art('start', 8, 'float'), el('h1', { class: 'display load-name', text: name }), el('div', { class: 'track' }), el('div', { class: 'line', text: phase }));
  },
  patch: (root) => {
    const line = root.querySelector('.line');
    if (line) {
      line.textContent = phase;
    }
  }
});

const accountMenu = () => {
  const label = signedIn() ? account.login ?? '' : 'guest · not signed in';
  const who = el('div', { class: 'who' }, avatarOf(), el('span', { class: 'label', text: label }));
  const session = signedIn() ? [el('div', { class: 'divider' }), menuRow('sign out', signOut)] : [];
  const signInRow = signedIn() || account.signIn === SignIn.Unavailable ? [] : [el('button', { class: 'pill primary small signin', text: 'sign in with GitHub', on: signIn })];
  return el('div', { class: 'menu' }, who, ...signInRow, menuRow('docs', link(DOCS_URL), '↗'), ...session);
};

const menuRow = (label: string, on: () => void, hint = '') => el('button', { class: 'row', on }, el('span', { text: label }), el('span', { class: 'hint', text: hint }));

async function signOut() {
  await fetch(CLOUD_API.signOut, { method: 'POST' });
  window.location.reload();
}

const avatarOf = () => {
  if (signedIn() && account.avatar) {
    const image = el('img', { class: 'avatar' }) as HTMLImageElement;
    image.src = account.avatar;
    image.alt = '';
    return image;
  }
  return el('span', { class: `avatar${signedIn() ? '' : ' guest'}`, text: (account.login ?? 'guest')[0] });
};

const accountChip = () =>
  el('button', { class: 'chip', on: () => ((menuOpen = !menuOpen), renderBar()) }, avatarOf(), el('span', { text: signedIn() ? account.login ?? '' : 'guest' }));

const tabChip = () => {
  if (!opened) {
    return [];
  }
  const state = failed() ? 'failed' : phase === Phase.Ready ? 'ready' : 'starting';
  return [el('button', { class: `tab${route === Route.Project ? ' on' : ''}`, on: () => go(Route.Project) }, el('span', { class: `dot ${state}` }), el('span', { class: 'name', text: shortName(opened.repo) }))];
};

const toolsToggle = () => (inProject() ? [el('button', { class: `tools-toggle${toolsOpen ? ' on' : ''}`, text: '⋯', title: 'project actions', on: () => ((toolsOpen = !toolsOpen), renderBar()) })] : []);

const fitLayout = () => shellHost().classList.toggle('phone', layoutOf(window.innerWidth) === Layout.Phone);

const inProject = () => route === Route.Project && phase === Phase.Ready;

function renderBar() {
  if (route === Route.Landing || route === Route.Onboarding) {
    bar.replaceChildren();
    return;
  }
  const home = el('button', { class: `home${route === Route.Project ? '' : ' on'}`, html: mark(), title: 'projects', on: () => go(Route.Home) });
  tools.hidden = !inProject();
  tools.classList.toggle('open', toolsOpen);
  bar.replaceChildren(home, ...tabChip(), el('span', { class: 'grow' }), ...toolsToggle(), tools, accountChip());
  shellRoot().querySelector('.menu')?.remove();
  if (menuOpen) {
    shellRoot().append(accountMenu());
  }
}

const viewOf = (): View => {
  const views: Record<Route, () => View> = {
    [Route.Landing]: landingView,
    [Route.Onboarding]: onboardingView,
    [Route.Home]: dashboardView,
    [Route.Picker]: pickerView,
    [Route.Branch]: branchView,
    [Route.Project]: loadingView
  };
  return views[route]();
};

function render() {
  renderBar();
  project.hidden = !inProject();
  main.hidden = inProject();
  const view = viewOf();
  const current = main.firstElementChild as HTMLElement | null;
  if (current && view.key === shownKey && view.patch) {
    view.patch(current);
    return;
  }
  if (current && view.key === shownKey) {
    return;
  }
  const root = view.build();
  root.classList.add('enter');
  shownKey = view.key;
  main.replaceChildren(root);
}

const renderRefusal = () => {
  shellRoot().querySelector('.update-notice')?.remove();
  if (!refused || !inProject()) {
    return;
  }
  const notice = refused;
  const later = () => {
    refused = null;
    renderRefusal();
  };
  shellRoot().append(el('div', { class: 'update-notice', role: 'status' }, el('div', { class: 'copy' }, el('div', { class: 'title', text: GIVE_ACCESS }), el('div', { class: 'body', text: notice.error })), el('div', { class: 'actions' }, pill('give access', 'primary small', link(notice.installUrl)), pill('later', 'outline small', later))));
};

window.addEventListener(ACCESS_EVENT, (event) => {
  refused = (event as CustomEvent<Refusal>).detail;
  shownKey = '';
  render();
  renderRefusal();
});

window.addEventListener(EXIT_EVENT, (event) => {
  lastExit = (event as CustomEvent<DevExit>).detail;
});

window.addEventListener(PHASE_EVENT, (event) => {
  phase = (event as CustomEvent<string>).detail;
  render();
});

document.addEventListener('click', (event) => {
  const target = clickedIn(event);
  if (menuOpen && !target.closest('.menu') && !target.closest('.chip')) {
    menuOpen = false;
    renderBar();
  }
  if (toolsOpen && !target.closest('.project-tools') && !target.closest('.tools-toggle')) {
    toolsOpen = false;
    renderBar();
  }
});

async function start() {
  const response = await fetch(CLOUD_API.me);
  account = response.ok ? await response.json() : account;
  const deep = deepLinkOf(window.location.pathname, window.location.search);
  if (deep) {
    guest = true;
    openRepo(deep.ref ? `${deep.repo}@${deep.ref}` : deep.repo, { room: deep.room });
    return;
  }
  const welcomed = signedIn() || guest;
  route = welcomed || onboarded(store) ? firstRoute() : Route.Landing;
  render();
}

window.addEventListener('resize', fitLayout);
refetchOnFocus(window, () => route === Route.Picker && signedIn(), () => void loadRepos());
fitLayout();
void start();
