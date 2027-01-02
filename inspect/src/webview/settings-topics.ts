import type { Component } from 'svelte';
import Archive from '@lucide/svelte/icons/archive';
import AppWindow from '@lucide/svelte/icons/app-window';
import Bell from '@lucide/svelte/icons/bell';
import Blocks from '@lucide/svelte/icons/blocks';
import Bot from '@lucide/svelte/icons/bot';
import CircleUser from '@lucide/svelte/icons/circle-user-round';
import Info from '@lucide/svelte/icons/info';
import Keyboard from '@lucide/svelte/icons/keyboard';
import Monitor from '@lucide/svelte/icons/monitor';
import PenTool from '@lucide/svelte/icons/pen-tool';
import Pencil from '@lucide/svelte/icons/pencil';
import Play from '@lucide/svelte/icons/play';
import Shield from '@lucide/svelte/icons/shield';
import Smartphone from '@lucide/svelte/icons/smartphone';
import { AccountState, type CloudAction, type CloudState, ToHost } from '../messages';
import type { GithubMenu } from '../host/github-account';
import type { Team } from '../host/teams';
import { helpLinks, SettingKey, SETTINGS, type ReportFacts, type SettingRow } from '../settings';
import { cloudRowsOf } from './cloud-menu';
import { githubRowOf } from './github-view';
import { PLAN_URL } from './logo-menu';
import type { Pairing } from './rail-phone';
import { teamMenuOf } from './team-view';
import { isGuestAccount, type AccountView } from './visitor-account';

export enum Topic {
  Account = 'account',
  Window = 'window',
  Editing = 'editing',
  App = 'app',
  Agents = 'agents',
  Notifications = 'notifications',
  Devices = 'devices',
  Imports = 'imports',
  Connections = 'connections',
  Desktop = 'desktop',
  Privacy = 'privacy',
  Backups = 'backups',
  Shortcuts = 'shortcuts',
  About = 'about'
}

type TopicLook = { label: string; icon: Component<{ size?: number }> };

export const TOPICS: Record<Topic, TopicLook> = {
  [Topic.Account]: { label: 'Account and team', icon: CircleUser },
  [Topic.Window]: { label: 'Window and preview', icon: AppWindow },
  [Topic.Editing]: { label: 'Editing', icon: Pencil },
  [Topic.App]: { label: 'Running your app', icon: Play },
  [Topic.Agents]: { label: 'AI agents', icon: Bot },
  [Topic.Notifications]: { label: 'Notifications', icon: Bell },
  [Topic.Devices]: { label: 'Phone and devices', icon: Smartphone },
  [Topic.Imports]: { label: 'Design imports', icon: PenTool },
  [Topic.Connections]: { label: 'Connections', icon: Blocks },
  [Topic.Desktop]: { label: 'Desktop app', icon: Monitor },
  [Topic.Privacy]: { label: 'Privacy', icon: Shield },
  [Topic.Backups]: { label: 'Backups', icon: Archive },
  [Topic.Shortcuts]: { label: 'Shortcuts', icon: Keyboard },
  [Topic.About]: { label: 'About and help', icon: Info }
};

const TOPIC_OF: Record<SettingKey, Topic> = {
  [SettingKey.Layout]: Topic.Window,
  [SettingKey.DefaultSize]: Topic.Window,
  [SettingKey.Styling]: Topic.Editing,
  [SettingKey.EditDestination]: Topic.Editing,
  [SettingKey.PreviewUnknown]: Topic.Editing,
  [SettingKey.SyncSelection]: Topic.Editing,
  [SettingKey.AutoReplayFlows]: Topic.Editing,
  [SettingKey.Motion]: Topic.Editing,
  [SettingKey.DevCommand]: Topic.App,
  [SettingKey.AutoInstall]: Topic.App,
  [SettingKey.KeepServerAlive]: Topic.App,
  [SettingKey.RouteGenerators]: Topic.App,
  [SettingKey.AiPermissions]: Topic.Agents,
  [SettingKey.ChatDetail]: Topic.Agents,
  [SettingKey.KeepRunning]: Topic.Agents,
  [SettingKey.KeepAwake]: Topic.Agents,
  [SettingKey.AutoUpdateAgents]: Topic.Agents,
  [SettingKey.Notifications]: Topic.Notifications,
  [SettingKey.NotifyFinished]: Topic.Notifications,
  [SettingKey.NotifyPermission]: Topic.Notifications,
  [SettingKey.NotifyPhone]: Topic.Notifications,
  [SettingKey.NotifyReport]: Topic.Notifications,
  [SettingKey.ConnectDevices]: Topic.Devices,
  [SettingKey.StayReachable]: Topic.Devices,
  [SettingKey.CarryOn]: Topic.Devices,
  [SettingKey.RelayUrl]: Topic.Devices,
  [SettingKey.FigmaComponents]: Topic.Imports,
  [SettingKey.Penpot]: Topic.Imports,
  [SettingKey.Telemetry]: Topic.Privacy
};

export const rowsOf = (topic: Topic, hidden: SettingKey[]): SettingRow[] => SETTINGS.filter((row) => TOPIC_OF[row.key] === topic && !hidden.includes(row.key));

export const rowsFound = (query: string, hidden: SettingKey[]): SettingRow[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  return SETTINGS.filter((row) => !hidden.includes(row.key) && words.every((word) => `${row.label} ${row.hint} ${TOPICS[TOPIC_OF[row.key]].label}`.toLowerCase().includes(word)));
};

export type TopicAction = { id: string; label: string; hint?: string; button?: string; stays?: boolean; run?: () => void };

export type TopicPorts = {
  account: AccountView;
  onaccount: (kind: ToHost.SignIn | ToHost.CancelSignIn | ToHost.SignOut) => void;
  teams: Team[];
  onteam: (id: string) => void;
  onmanage: () => void;
  github: GithubMenu | null;
  ongithub: () => void;
  cloud: CloudState | null;
  oncloud: (action: CloudAction) => void;
  signIn?: { status: string; ask: () => void };
  onconnectors: () => void;
  onplugins: () => void;
  onconnect: () => void;
  ongoals: () => void;
  onroutines: () => void;
  pairing: Pairing | null;
  onphone: () => void;
  onphoneremove: (id: string) => void;
  facts: ReportFacts | null;
  updates?: { ready: boolean; act: () => void };
  onlink: (url: string) => void;
};

function accountAction({ account, onaccount }: TopicPorts): TopicAction {
  if (account.state === AccountState.SignedIn) {
    return { id: 'account', label: account.email ?? 'Signed in', hint: 'Signed in to Feega.', button: 'Sign out', run: () => onaccount(ToHost.SignOut) };
  }
  if (account.state === AccountState.Waiting) {
    return { id: 'account', label: 'Waiting for the browser', button: 'Cancel', stays: true, run: () => onaccount(ToHost.CancelSignIn) };
  }

  return { id: 'account', label: isGuestAccount(account) ? 'Guest' : 'Not signed in', hint: 'Optional. Editing works without an account.', button: 'Sign in', stays: true, run: () => onaccount(ToHost.SignIn) };
}

function teamActions({ teams, onteam, onmanage }: TopicPorts): TopicAction[] {
  const team = teamMenuOf(teams);
  if (!team) {
    return [];
  }
  const others = team.switchable ? teams.filter((one) => one.id !== team.current.id) : [];

  return [
    { id: 'team', label: team.current.name, hint: 'Your current team.', button: 'Manage team', run: onmanage },
    ...others.map((one) => ({ id: `team-${one.id}`, label: one.name, button: 'Switch', stays: true, run: () => onteam(one.id) }))
  ];
}

function connectionActions(ports: TopicPorts): TopicAction[] {
  const github = githubRowOf(ports.github);
  const cloud = ports.cloud ? cloudRowsOf(ports.cloud) : [];

  return [
    { id: 'connectors', label: 'Apps', hint: 'Gmail, Notion, Slack and others your agent can use.', button: 'Connect apps', run: ports.onconnectors },
    { id: 'plugins', label: 'Plugins', hint: 'Add, turn off or remove plugins.', button: 'Browse plugins', run: ports.onplugins },
    { id: 'agent', label: 'Your own agent', hint: 'Use Feega from an agent in your terminal or editor.', button: 'Connect', run: ports.onconnect },
    ...(ports.signIn ? [{ id: 'sign-in', label: 'App sign-in', hint: `Your browser sign-in, used in the preview: ${ports.signIn.status}.`, button: 'Open', run: ports.signIn.ask }] : []),
    ...(github ? [{ id: 'github', label: 'GitHub', hint: github, button: 'Open', run: ports.ongithub }] : []),
    ...cloud.map((row) => ({ id: `cloud-${row.action}`, label: row.label, button: 'Open', run: () => ports.oncloud(row.action) }))
  ];
}

function deviceActions({ pairing, onphone, onphoneremove }: TopicPorts): TopicAction[] {
  if (!pairing) {
    return [];
  }

  return [
    { id: 'phone', label: 'Your phone', hint: 'Open this project on your phone with a QR code.', button: 'Connect a phone', run: onphone },
    ...pairing.phones.map((phone) => ({ id: `phone-${phone.id}`, label: phone.name, hint: 'Paired phone.', button: 'Remove', stays: true, run: () => onphoneremove(phone.id) }))
  ];
}

function aboutActions({ facts, updates, onlink }: TopicPorts): TopicAction[] {
  return [
    { id: 'version', label: `Feega ${facts?.version ?? ''}`.trim(), hint: facts ? `${facts.framework}, ${facts.styling}` : undefined, ...(updates && { button: updates.ready ? 'Restart to update' : 'Check for updates', run: updates.act }) },
    ...helpLinks(facts).map((link) => ({ id: link.label, label: link.label, button: 'Open', run: () => onlink(link.url) }))
  ];
}

export const actionsOf = (ports: TopicPorts): Partial<Record<Topic, TopicAction[]>> => ({
  [Topic.Account]: [accountAction(ports), { id: 'plan', label: 'Plan and billing', hint: 'Opens your account page.', button: 'Open', run: () => ports.onlink(PLAN_URL) }, ...teamActions(ports)],
  [Topic.Agents]: [
    { id: 'goals', label: 'Goals and memory', hint: 'What your agents know about this project.', button: 'Open', run: ports.ongoals },
    { id: 'routines', label: 'Routines', hint: 'Work your agents do on a schedule.', button: 'Open', run: ports.onroutines }
  ],
  [Topic.Devices]: deviceActions(ports),
  [Topic.Connections]: connectionActions(ports),
  [Topic.About]: aboutActions(ports)
});
