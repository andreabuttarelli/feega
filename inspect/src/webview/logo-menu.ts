export enum LogoPage {
  Root = 'root',
  Settings = 'settings',
  Group = 'group',
  Choice = 'choice',
  Account = 'account',
  SignIn = 'app sign-in',
  Plugins = 'plugins',
  Shortcuts = 'shortcuts',
  Feedback = 'feedback'
}

export enum LogoPlace {
  Rail = 'rail',
  Header = 'header'
}

export type ShortcutRow = { name: string; keys: string };

export const SHORTCUTS: ShortcutRow[] = [
  { name: 'Switch project', keys: '⇧⌘O' },
  { name: 'Hide the side rail', keys: '⌘.' },
  { name: 'Settings', keys: '⌘,' },
  { name: 'Undo', keys: '⌘Z' },
  { name: 'Redo', keys: '⇧⌘Z' },
  { name: 'Close the tab', keys: '⌘W' },
  { name: 'Reopen the tab', keys: '⇧⌘T' },
  { name: 'Hide the right bar', keys: '⌘\\' }
];

export const PLAN_URL = 'https://oh.feega.app/app/settings/billing';
