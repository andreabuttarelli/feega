export enum LogoPage {
  Root = 'root',
  Settings = 'settings',
  Group = 'group',
  Choice = 'choice',
  Account = 'account',
  SignIn = 'app sign-in',
  Plugins = 'plugins',
  Shortcuts = 'shortcuts',
  Feedback = 'feedback',
  Goals = 'goals and memory',
  Routines = 'routines'
}

export enum LogoPlace {
  Rail = 'rail',
  Header = 'header'
}

export type ShortcutRow = { name: string; keys: string };

export enum HostShell {
  Desktop = 'desktop',
  Browser = 'browser'
}

const DESKTOP_SHORTCUTS: ShortcutRow[] = [
  { name: 'Switch project', keys: '⇧⌘O' },
  { name: 'Settings', keys: '⌘,' },
  { name: 'Close the tab', keys: '⌘W' },
  { name: 'Reopen the tab', keys: '⇧⌘T' }
];

const SHARED_SHORTCUTS: ShortcutRow[] = [
  { name: 'Hide the side rail', keys: '⌘.' },
  { name: 'Undo', keys: '⌘Z' },
  { name: 'Redo', keys: '⇧⌘Z' },
  { name: 'Layers', keys: '⇧⌘\\' }
];

export const shortcutRows = (shell: HostShell): ShortcutRow[] => (shell === HostShell.Desktop ? [...DESKTOP_SHORTCUTS, ...SHARED_SHORTCUTS] : SHARED_SHORTCUTS);

export const PLAN_URL = 'https://oh.feega.app/app/settings/billing';
