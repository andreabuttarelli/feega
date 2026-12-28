export enum ActionClass {
  Show = 'show',
  Read = 'read',
  Edit = 'edit',
  Run = 'run',
  Network = 'network',
  Send = 'send',
  Memory = 'memory',
  Approve = 'approve'
}

export type ToolFacts = { kind: string; title: string; command?: string; paths?: string[] };

export const word = (names: string): RegExp => new RegExp(`(?<![a-z])(${names})(?![a-z])`, 'i');

type FeegaTool = { actionClass: ActionClass; says: string; doing: string };

export const FEEGA_TOOLS: Record<string, FeegaTool> = {
  feega_show: { actionClass: ActionClass.Show, says: 'wants to show you something in the editor', doing: 'Showing you something' },
  feega_top_bar: { actionClass: ActionClass.Show, says: 'wants to change the buttons of the top bar', doing: 'Changing the top bar' },
  feega_point: { actionClass: ActionClass.Show, says: 'wants to point at an element on the page', doing: 'Pointing at the page' },
  feega_screenshot: { actionClass: ActionClass.Show, says: 'wants to look at the page', doing: 'Looking at the page' },
  feega_context: { actionClass: ActionClass.Show, says: 'wants to read what you selected in the editor', doing: 'Reading what you selected' },
  feega_changes: { actionClass: ActionClass.Show, says: 'wants to read the edits made in the editor', doing: 'Reading the edits' },
  feega_check: { actionClass: ActionClass.Show, says: 'wants to check the running page', doing: 'Checking the page' },
  feega_design: { actionClass: ActionClass.Show, says: 'wants to read the design of the project', doing: 'Reading the design of the project' },
  feega_skill_read: { actionClass: ActionClass.Show, says: 'wants to read a skill', doing: 'Reading a skill' },
  feega_git: { actionClass: ActionClass.Run, says: 'wants to use git on the project', doing: 'Looking at the branch' },
  feega_team: { actionClass: ActionClass.Run, says: 'wants to talk to another agent', doing: 'Talking to another agent' },
  feega_swarm: { actionClass: ActionClass.Run, says: 'wants to test the pages with simulated visitors', doing: 'Testing the pages' },
  feega_review: { actionClass: ActionClass.Run, says: 'wants to review a change', doing: 'Reviewing the change' },
  feega_worktree: { actionClass: ActionClass.Run, says: 'wants to open a worktree of another project', doing: 'Opening another copy of the project' },
  feega_delegate: { actionClass: ActionClass.Run, says: 'wants to start a background agent', doing: 'Starting a background agent' },
  feega_app_tools: { actionClass: ActionClass.Network, says: 'wants to use a connected app', doing: 'Using a connected app' },
  feega_penpot: { actionClass: ActionClass.Network, says: 'wants to read a Penpot file', doing: 'Reading the Penpot file' },
  feega_variant: { actionClass: ActionClass.Edit, says: 'wants to change a design variant', doing: 'Working on a variant' },
  feega_prototype: { actionClass: ActionClass.Edit, says: 'wants to show you a few directions', doing: 'Drawing the directions' },
  feega_view: { actionClass: ActionClass.Edit, says: 'wants to change a data view', doing: 'Making the table' },
  feega_props: { actionClass: ActionClass.Edit, says: 'wants to change the props of a component', doing: 'Changing the component' },
  feega_boards: { actionClass: ActionClass.Edit, says: 'wants to change a board', doing: 'Working on the board' },
  feega_nav: { actionClass: ActionClass.Edit, says: 'wants to change the editor navigation', doing: 'Changing the navigation' },
  feega_session: { actionClass: ActionClass.Edit, says: 'wants to change the editing session', doing: 'Checking the session' },
  feega_edit: { actionClass: ActionClass.Edit, says: 'wants to change where your edits go', doing: 'Checking where edits go' },
  feega_tokens: { actionClass: ActionClass.Edit, says: 'wants to replace raw values with design tokens', doing: 'Linking colours and text styles' },
  feega_deploy: { actionClass: ActionClass.Edit, says: 'wants to change the deploy script', doing: 'Changing the deploy script' },
  feega_flow_save: { actionClass: ActionClass.Edit, says: 'wants to save a flow', doing: 'Saving the flow' },
  feega_routines: { actionClass: ActionClass.Edit, says: 'wants to change a routine', doing: 'Setting up the routine' },
  feega_plugin: { actionClass: ActionClass.Edit, says: 'wants to build a tool for the editor', doing: 'Building the tool' },
  feega_outbox: { actionClass: ActionClass.Edit, says: 'wants to write a message for you to approve', doing: 'Writing a message for you' },
  feega_memory: { actionClass: ActionClass.Memory, says: 'wants to use its memory', doing: 'Using its memory' },
  feega_never_suggest: { actionClass: ActionClass.Memory, says: 'wants to note what never to suggest again', doing: 'Saving what not to suggest' },
  feega_template_start: { actionClass: ActionClass.Edit, says: 'wants to start an app from a template', doing: 'Starting the app' },
  feega_telegram: { actionClass: ActionClass.Send, says: 'wants to message you on Telegram', doing: 'Writing to you on Telegram' }
};

const FEEGA_NAME = /(?<![a-z])feega(_[a-z]+)+/g;

export const feegaToolOf = (title: string): string | undefined => (title.match(FEEGA_NAME) ?? []).find((name) => name in FEEGA_TOOLS);

const OTHER_TOOLS: Record<string, string> = { ToolSearch: 'Getting the tools ready' };

export const doingOf = (title: string): string | null => FEEGA_TOOLS[feegaToolOf(title) ?? '']?.doing ?? OTHER_TOOLS[title] ?? null;

export const cardTitleOf = (title: string, who: string): string => {
  const says = FEEGA_TOOLS[feegaToolOf(title) ?? '']?.says;

  return says ? `${who} ${says}` : title;
};

const BY_TITLE: { pattern: RegExp; actionClass: ActionClass }[] = [
  { pattern: word('approve|accept[_ ]proposal|proposal[_ ]accept'), actionClass: ActionClass.Approve },
  { pattern: word('memory|remember'), actionClass: ActionClass.Memory },
  { pattern: word('composio|send|publish|reply|forward|telegram|slack|whatsapp|tweet'), actionClass: ActionClass.Send }
];

const BY_KIND: Record<string, ActionClass> = {
  read: ActionClass.Read,
  search: ActionClass.Read,
  think: ActionClass.Read,
  edit: ActionClass.Edit,
  delete: ActionClass.Edit,
  move: ActionClass.Edit,
  execute: ActionClass.Run,
  fetch: ActionClass.Network
};

const TITLED_KINDS = new Set(['other', 'switch_mode']);

const SEGMENT_BREAK = /&&|\|\||[;|]/g;
const UNSAFE_SHELL = /[<>`&]|\$\(/;
const ANY_ARGS = String.raw`(\s\S*)*`;
const READ_ONLY_SEGMENT = new RegExp(`^((git\\s+(status|diff|log|show|rev-parse|ls-files|blame)|git\\s+remote\\s+-v|ls|cat|pwd|head|tail|wc|which|echo|rg|grep)${ANY_ARGS}|git\\s+branch(\\s+(--show-current|--list|-[avr]+))*)$`);

const readsOnly = (command: string): boolean => {
  const segments = command.split(SEGMENT_BREAK);

  return segments.every((segment) => !UNSAFE_SHELL.test(segment) && READ_ONLY_SEGMENT.test(segment.trim()));
};

export function classOf({ kind, title, command }: ToolFacts): ActionClass {
  if (kind === 'execute' && command !== undefined && readsOnly(command)) {
    return ActionClass.Read;
  }

  const own = TITLED_KINDS.has(kind) ? FEEGA_TOOLS[feegaToolOf(title) ?? ''] : undefined;
  if (own) {
    return own.actionClass;
  }
  const titled = TITLED_KINDS.has(kind) ? BY_TITLE.find((row) => row.pattern.test(title)) : undefined;

  return titled?.actionClass ?? BY_KIND[kind] ?? ActionClass.Run;
}
