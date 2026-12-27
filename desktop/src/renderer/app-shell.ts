import { inChatLayout } from '../../../inspect/src/webview/chat-layout';
import { el, run, type View } from '../../../packages/home-ui/src/dom';
import type { ShellState } from '../main/types';
import { mark } from './brand';
import { ICON_FOLDER, ICON_GLOBE, ICON_LINK, ICON_MONITOR, ICON_SETTINGS, ICON_USERS } from './nav-icons';
import { popover } from './popover';
import { teamSwitch, type TeamHomeBridge } from './team-home';

export enum NavItem {
  Projects = 'projects',
  Studios = 'studios',
  Machines = 'machines',
  Links = 'links',
  Team = 'team',
  Settings = 'settings'
}

type NavEntry = { id: NavItem; label: string; icon: string };

const NAV: NavEntry[] = [
  { id: NavItem.Projects, label: 'projects', icon: ICON_FOLDER },
  { id: NavItem.Links, label: 'links', icon: ICON_LINK },
  { id: NavItem.Studios, label: 'studios', icon: ICON_GLOBE },
  { id: NavItem.Machines, label: 'machines', icon: ICON_MONITOR },
  { id: NavItem.Team, label: 'team', icon: ICON_USERS },
  { id: NavItem.Settings, label: 'settings', icon: ICON_SETTINGS }
];

const CHAT_LABELS: Partial<Record<NavItem, string>> = { [NavItem.Machines]: 'computers and phones' };
const CHAT_HIDDEN = new Set<NavItem>([NavItem.Projects, NavItem.Links]);

const navFor = (state: ShellState): NavEntry[] => {
  if (!inChatLayout(state.editor)) {
    return NAV;
  }
  const hasStudios = state.home.some((row) => row.dir === null && row.projectId !== null);

  return NAV.filter((entry) => !CHAT_HIDDEN.has(entry.id) && (entry.id !== NavItem.Studios || hasStudios)).map((entry) => ({ ...entry, label: CHAT_LABELS[entry.id] ?? entry.label }));
};

const BRAND_MARK_SIZE = 20;
const GUEST = 'guest';

export type ShellDeps = {
  go: (item: NavItem) => void;
  team: TeamHomeBridge;
  billing: () => Promise<void>;
  signOut: () => Promise<void>;
};

const brand = () => el('div', { class: 'side-brand', html: mark(BRAND_MARK_SIZE) }, el('span', { class: 'wordmark', text: 'feega' }));

const navLink = (entry: NavEntry, active: NavItem | null, deps: ShellDeps) => {
  const link = el('button', { class: 'side-link', on: () => deps.go(entry.id) }, el('span', { class: 'side-icon', html: entry.icon }), el('span', { text: entry.label }));
  if (entry.id === active) {
    link.setAttribute('aria-current', 'page');
  }
  link.dataset.testid = `nav-${entry.id}`;

  return link;
};

const item = (text: string, on: () => void) => el('button', { class: 'fd-item', text, on });

const accountMenuItems = (state: ShellState, deps: ShellDeps) => {
  if (!state.email) {
    return [item('Sign in', run(() => deps.team.signIn()))];
  }

  return [
    el('div', { class: 'fd-menu-label' }, el('span', { class: 'email', text: state.email })),
    el('div', { class: 'fd-sep' }),
    item('Settings', () => deps.go(NavItem.Settings)),
    item('Team', () => deps.go(NavItem.Team)),
    item('Billing', run(() => deps.billing())),
    item('Sign out', run(() => deps.signOut()))
  ];
};

const account = (state: ShellState, deps: ShellDeps) => {
  const label = state.email ?? GUEST;
  const trigger = el('button', { class: 'side-account' }, el('span', { class: `face${state.email ? '' : ' guest'}`, text: label[0]?.toUpperCase() ?? '' }), el('span', { class: 'side-account-name', text: label }));
  trigger.dataset.testid = 'account-menu';
  const menu = el('div', { class: 'fd-menu up', role: 'menu' }, ...accountMenuItems(state, deps));
  popover(trigger, menu);

  return el('div', { class: 'side-slot account-slot' }, trigger, menu);
};

const sidebar = (state: ShellState, active: NavItem | null, deps: ShellDeps) =>
  el('aside', { class: 'side' }, brand(), teamSwitch(state, deps.team, () => deps.go(NavItem.Team)), el('nav', { class: 'side-nav' }, ...navFor(state).map((entry) => navLink(entry, active, deps))), account(state, deps));

export const shellView = (state: ShellState, view: View, active: NavItem | null, deps: ShellDeps): View => ({
  key: view.key,
  build: () => el('div', { class: 'app-shell' }, sidebar(state, active, deps), el('div', { class: 'shell-content' }, view.build())),
  patch: view.patch ? (root) => view.patch?.(root.querySelector('.shell-content > *') as HTMLElement) : undefined
});
