import { POLICY_ROWS, Policy } from './host/ai/permission-policy';
import { DEFAULT_DESTINATION, EDIT_DESTINATIONS, EditDestination } from './host/edit-destination/destination';
import { DEFAULT_KEEP_RUNNING, KEEP_RUNNING, KeepRunning } from './host/agent-runs/detached/keep-running';
import { ChatDetail, DETAIL_DEFAULT, DETAIL_RULES } from './chat-detail';

export enum SettingKey {
  Telemetry = 'feegaInspect.telemetry',
  Styling = 'feegaInspect.styling',
  DevCommand = 'feegaInspect.devCommand',
  AutoInstall = 'feegaInspect.autoInstall',
  DefaultSize = 'feegaInspect.defaultSize',
  KeepServerAlive = 'feegaInspect.keepServerAlive',
  SyncSelection = 'feegaInspect.syncSelection',
  CarryOn = 'feegaInspect.carryOn',
  PreviewUnknown = 'feegaInspect.previewUnknown',
  AiPermissions = 'feegaInspect.aiPermissions',
  Notifications = 'feegaInspect.notifications',
  NotifyFinished = 'feegaInspect.notifyFinished',
  NotifyPermission = 'feegaInspect.notifyPermission',
  NotifyReport = 'feegaInspect.notifyReport',
  NotifyPhone = 'feegaInspect.notifyPhone',
  RouteGenerators = 'feegaInspect.routeGenerators',
  Motion = 'feegaInspect.motion',
  FigmaComponents = 'feegaInspect.figmaComponents',
  Penpot = 'feegaInspect.penpot',
  AutoReplayFlows = 'feegaInspect.autoReplayFlows',
  ChatDetail = 'feegaInspect.chatDetail',
  EditDestination = 'feegaInspect.editDestination',
  KeepRunning = 'feega.agents.keepRunning',
  KeepAwake = 'feega.agents.keepAwake',
  StayReachable = 'feega.agents.stayReachable',
  ConnectDevices = 'feega.devices.connectAutomatically',
  AutoUpdateAgents = 'feega.agents.autoUpdate',
  RelayUrl = 'feegaInspect.relayUrl',
  Layout = 'feegaInspect.layout'
}

export enum StylingChoice {
  Auto = 'auto',
  Tailwind = 'tailwind',
  Css = 'css'
}

export enum LayoutChoice {
  Classic = 'classic',
  Chat = 'chat'
}

export const SETTINGS_FILE_ENV = 'FEEGA_SETTINGS_FILE';
export const LAYOUT_ENV = 'FEEGA_LAYOUT';

export enum SettingGroup {
  General = 'General',
  DevServer = 'App',
  Agents = 'AI agents',
  Notifications = 'Notifications'
}

export type SettingValue = string | boolean;

export enum Control {
  Switch = 'switch',
  Select = 'select',
  Text = 'text'
}

export type SettingRow = {
  key: SettingKey;
  group: SettingGroup;
  label: string;
  hint: string;
  fallback: SettingValue;
  choices?: { value: string; label: string }[];
};

export const SETTINGS: SettingRow[] = [
  { key: SettingKey.Telemetry, group: SettingGroup.General, label: 'Anonymous usage counts', hint: 'Sessions, edits, session length, editor, OS and device kind. No code, no paths.', fallback: true },
  {
    key: SettingKey.Styling, group: SettingGroup.General,
    label: 'Write styles as',
    hint: 'Auto: Tailwind classes when the project has Tailwind; otherwise a rule in the component style block (Svelte, Vue), or an inline style in files without a stylesheet.',
    fallback: StylingChoice.Auto,
    choices: [
      { value: StylingChoice.Auto, label: 'Auto' },
      { value: StylingChoice.Tailwind, label: 'Tailwind classes' },
      { value: StylingChoice.Css, label: 'CSS' }
    ]
  },
  { key: SettingKey.DevCommand, group: SettingGroup.DevServer, label: 'Start command', hint: 'Empty: detected from package.json.', fallback: '' },
  { key: SettingKey.AutoInstall, group: SettingGroup.DevServer, label: 'Install dependencies automatically', hint: 'When node_modules is missing, Feega installs with your package manager before starting your app. The FEEGA_NO_INSTALL=1 environment variable turns it off too.', fallback: true },
  {
    key: SettingKey.DefaultSize, group: SettingGroup.General,
    label: 'Default device',
    hint: 'Size the preview opens at.',
    fallback: 'full',
    choices: [
      { value: 'full', label: 'Full' },
      { value: 'desktop', label: 'Desktop' },
      { value: 'tablet', label: 'Tablet' },
      { value: 'phone', label: 'Phone' }
    ]
  },
  {
    key: SettingKey.KeepServerAlive, group: SettingGroup.DevServer,
    label: 'Keep the app running after closing',
    hint: 'Minutes the app Feega started stays warm after the panel closes, so reopening is instant. Closing the window always stops it.',
    fallback: '10',
    choices: [
      { value: '0', label: 'Stop on close' },
      { value: '10', label: '10 minutes' },
      { value: '30', label: '30 minutes' },
      { value: '60', label: '1 hour' }
    ]
  },
  {
    key: SettingKey.SyncSelection, group: SettingGroup.General,
    label: 'Show the selection in the editor',
    hint: 'Selecting an element reveals its source beside Feega with the line selected, so coding agents that read the editor selection see it.',
    fallback: true
  },
  {
    key: SettingKey.CarryOn, group: SettingGroup.General,
    label: 'Carry my work to Cloud and my other computers',
    hint: 'Keeps a copy of your unsaved work on GitHub, or with Feega for a public repo, so you can carry on from Cloud, your phone or another computer. Your files are never touched, and files with secrets stay here. Each project asks once.',
    fallback: false
  },
  {
    key: SettingKey.PreviewUnknown, group: SettingGroup.General,
    label: 'Preview edits with unknown impact',
    hint: 'When Feega cannot tell where an edit will land (global CSS, a class built from props or a function, a CSS variable), it shows the diff and waits for Apply.',
    fallback: true
  },
  {
    key: SettingKey.AiPermissions, group: SettingGroup.Agents,
    label: 'AI agent permissions',
    hint: 'Default for new projects: when the AI tab asks before an agent edits a file or runs a command. Each project remembers its own choice.',
    fallback: Policy.Auto,
    choices: POLICY_ROWS.map((row) => ({ value: row.id, label: row.name }))
  },
  { key: SettingKey.Notifications, group: SettingGroup.Notifications, label: 'Notifications', hint: 'Tell me when an AI agent needs me while I am in another window or tab. Messages name the agent and the project, never code or prompts.', fallback: true },
  { key: SettingKey.NotifyFinished, group: SettingGroup.Notifications, label: 'Notify when an agent finishes', hint: 'Needs Notifications on.', fallback: true },
  { key: SettingKey.NotifyPermission, group: SettingGroup.Notifications, label: 'Notify when an agent needs permission', hint: 'Needs Notifications on.', fallback: true },
  { key: SettingKey.NotifyPhone, group: SettingGroup.Notifications, label: 'Notify my phone', hint: 'Push to the Feega mobile app when an agent needs an answer, finishes, or a proposal is ready. Names the agent and the chat title, never code or prompts. Off when DO_NOT_TRACK is set.', fallback: true },
  { key: SettingKey.NotifyReport, group: SettingGroup.Notifications, label: 'Daily project report', hint: 'Once a day at most, when Feega finds something new to improve in a project. Needs Notifications on.', fallback: true },
  {
    key: SettingKey.RouteGenerators, group: SettingGroup.DevServer,
    label: 'Run route generators to find examples',
    hint: 'Pages calls entries and getStaticPaths through your app to list example pages of dynamic routes. SvelteKit and Astro. This runs your project code.',
    fallback: true
  },
  {
    key: SettingKey.ChatDetail, group: SettingGroup.Agents,
    label: 'Chat detail',
    hint: 'Conversation: messages only, with one line saying what the agent is doing. Steps: adds one row per tool call. Full: everything the agent does, with its output.',
    fallback: DETAIL_DEFAULT,
    choices: Object.values(ChatDetail).map((level) => ({ value: level, label: DETAIL_RULES[level].label }))
  },
  {
    key: SettingKey.AutoUpdateAgents, group: SettingGroup.Agents,
    label: 'Update agent components',
    hint: 'Let Feega fetch newer official Claude Code and Codex components in the background, once a day, so new models show up without a Feega update. Your own installs are never touched.',
    fallback: true
  },
  {
    key: SettingKey.KeepRunning, group: SettingGroup.Agents,
    label: 'Agents keep running',
    hint: 'Even after the editor closes: a running agent carries on when you close the window, reload the extension or quit the app, and the chat picks it up when you reopen. Only while the editor is open: closing the editor stops the agent.',
    fallback: DEFAULT_KEEP_RUNNING,
    choices: Object.values(KeepRunning).map((value) => ({ value, label: KEEP_RUNNING[value].label }))
  },
  {
    key: SettingKey.KeepAwake, group: SettingGroup.Agents,
    label: 'Keep the computer awake while agents work',
    hint: 'The computer does not fall asleep while an agent is in a turn, and may sleep again when the last turn ends or an agent has waited ten minutes for your answer. The display may still turn off. Nothing is held under 20% battery. Works on macOS, Windows and Linux with systemd. A closed laptop lid still sleeps the computer.',
    fallback: true
  },
  {
    key: SettingKey.StayReachable, group: SettingGroup.Agents,
    label: 'Stay reachable from my phone',
    hint: 'While Feega runs, a paired phone and a plugged-in computer: the computer stays awake so the phone can always reach it. On battery it can sleep. A closed laptop lid still sleeps the computer.',
    fallback: false
  },
  {
    key: SettingKey.ConnectDevices, group: SettingGroup.General,
    label: 'Connect my devices',
    hint: 'Sign in with the same Feega account on your phone and it finds this computer while Feega is open. Off: connect with the QR code.',
    fallback: true
  },
  {
    key: SettingKey.EditDestination, group: SettingGroup.General,
    label: 'Where my edits go',
    hint: 'Default for new projects. Current branch: edits change the files of your checked-out branch. Separate worktree: edits go to a Feega worktree on a new feega/edit branch, so your branch and uncommitted work are never touched; merge it, open a pull request or discard it from the top bar. Each project remembers its own choice.',
    fallback: DEFAULT_DESTINATION,
    choices: Object.values(EditDestination).map((value) => ({ value, label: EDIT_DESTINATIONS[value].label }))
  },
  {
    key: SettingKey.AutoReplayFlows, group: SettingGroup.General,
    label: 'Replay flows after edits',
    hint: 'After you edit, Feega replays the recorded flows the edit touches in the background and warns you when one breaks.',
    fallback: true
  },
  {
    key: SettingKey.RelayUrl, group: SettingGroup.General,
    label: 'My relay',
    hint: 'Address of a relay you run, such as wss://relay.example.com. Empty: the Feega relay. Its signing key stays in FEEGA_RELAY_SIGNING_KEY or the key file, never here.',
    fallback: ''
  },
  {
    key: SettingKey.Motion, group: SettingGroup.General,
    label: 'Motion timeline (experimental)',
    hint: 'A timeline for the animations and transitions of the page: scrub them, change keyframes, duration, delay and easing, and write them back to CSS or Tailwind classes.',
    fallback: false
  },
  {
    key: SettingKey.FigmaComponents, group: SettingGroup.General,
    label: 'Figma components',
    hint: 'Import Figma components, with their variants and properties, as React or Svelte components, or link them to the ones your project already has.',
    fallback: true
  },
  {
    key: SettingKey.Penpot, group: SettingGroup.General,
    label: 'Penpot import',
    hint: 'Offer Penpot next to Figma when importing a design.',
    fallback: true
  },
  {
    key: SettingKey.Layout, group: SettingGroup.General,
    label: 'Window layout',
    hint: 'Chat puts one chat with your agent and the live page side by side. Classic is the editor as it was before. Also npx feega --layout=classic.',
    fallback: LayoutChoice.Chat,
    choices: [
      { value: LayoutChoice.Chat, label: 'Chat' },
      { value: LayoutChoice.Classic, label: 'Classic' }
    ]
  }
];

export const settingsOverriddenBy = (env: NodeJS.ProcessEnv): Partial<Settings> => {
  const layout = env[LAYOUT_ENV];

  return Object.values<string>(LayoutChoice).includes(layout ?? '') ? { [SettingKey.Layout]: layout } : {};
};

export const controlOf = (row: SettingRow): Control => {
  if (typeof row.fallback === 'boolean') {
    return Control.Switch;
  }

  return row.choices ? Control.Select : Control.Text;
};

export const groupedSettings = (hidden: SettingKey[] = []): { group: SettingGroup; rows: SettingRow[] }[] =>
  Object.values(SettingGroup).map((group) => ({ group, rows: SETTINGS.filter((row) => row.group === group && !hidden.includes(row.key)) }));

export type Settings = Record<SettingKey, SettingValue>;

export const settingsWith = (read: (row: SettingRow) => SettingValue | undefined): Settings =>
  Object.fromEntries(SETTINGS.map((row) => [row.key, read(row) ?? row.fallback])) as Settings;

export const LINKS = {
  docs: 'https://docs.feega.app/integrations/inspect/',
  plugins: 'https://docs.feega.app/integrations/plugins/',
  changelog: 'https://feega.app/changelog',
  dashboard: 'https://feega.app/',
  issues: 'https://github.com/andreabuttarelli/feega/issues/new',
  discord: 'https://discord.gg/PUp37DG6vr'
};

export type HelpLink = { label: string; url: string };

export function helpLinks(facts: ReportFacts | null): HelpLink[] {
  return [
    { label: 'Documentation', url: LINKS.docs },
    { label: "What's new", url: LINKS.changelog },
    { label: 'Send feedback', url: LINKS.discord },
    { label: 'Report a problem', url: facts ? issueUrl(facts) : LINKS.issues }
  ];
}

export type ReportFacts = { version: string; framework: string; styling: string };

export function issueUrl({ version, framework, styling }: ReportFacts): string {
  const url = new URL(LINKS.issues);
  url.searchParams.set('title', 'Feega: ');
  url.searchParams.set('body', `**What happened**\n\n\n**Expected**\n\n\n---\nFeega ${version} · framework: ${framework} · styling: ${styling}`);
  url.searchParams.set('labels', 'inspect');
  return url.toString();
}
