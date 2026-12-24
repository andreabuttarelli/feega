import { el, type View } from '../../../packages/home-ui/src/dom';
import { canvasSize, drawFeego, gridFor } from '../../../inspect/src/webview/pixel-feego';
import { abbreviations } from '../../../inspect/src/webview/project-menu';
import { ICON_CLOUD, ICON_FOLDER_OPEN, ICON_NEW, ICON_USER, LOGO_FEEGA, LOGO_FIGMA, LOGO_PENPOT } from './launch-icons';
import { ACTIONS, candidatesOf, type ActionPorts } from './launch-actions';
import { agentBrief, parseAgentReply } from './agent-reply';
import { matchIntent, type Candidate, type Step } from './intent';
import { Source } from '../../../packages/home-ui/src/new-project/model';
import { markOf } from './agent-mark';
import { remember, threadShown, type Line } from './thread';
import { NodeStatus, type AskOutcome, type RecentInfo, type ShellState, type TabInfo, TabStatus } from '../main/types';

export enum Situation {
  Opening = 'opening',
  Failed = 'failed',
  Idle = 'idle',
  Checking = 'checking',
  NoNode = 'no-node'
}

export type LaunchPorts = {
  pickFolder: () => void;
  openDir: (dir: string) => void;
  newApp: () => void;
  importDesign: (source: Source.Figma | Source.Penpot) => void;
  signIn: () => void;
  cloud: () => void;
  retry: (tab: string) => void;
  close: (tab: string) => void;
  installNode: () => void;
  checkNode: () => void;
  queueAsk: (tab: string, text: string) => void;
  forget: (dir: string) => void;
  leave: () => void;
  holdNewAsk: (text: string) => void;
  threadNow: (lines: Line[]) => void;
  chooseAgent: (id: string) => void;
  act: ActionPorts;
  askAgent?: (text: string, brief: ReturnType<typeof agentBrief>) => Promise<AskOutcome>;
  signInAgent: () => Promise<boolean>;
  switchTab: (tab: string) => void;
  home: () => void;
  account: () => void;
  signOut: () => void;
  newProduct: (text: string) => void;
  connectFigma: () => Promise<void>;
};

const RECENTS_SHOWN = 4;
const NO_ANSWER: AskOutcome = { kind: 'none' };
const UNANSWERED = 'I could not answer that right now. say "open" and a project name, tell me an idea, or paste a link.';
const STAGE_WIDTH = 300;
const TICK_MS = 100;
const SECOND_MS = 1000;
const TITLE_ROW = 'launch-title';
const ASK = 'what are we making?';
const ARROW = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>';

const FRIENDLY: [RegExp, string][] = [
  [/EADDRINUSE|address already in use/i, 'another program is using the port this project asks for. close it, then try again.'],
  [/no web app/i, 'there is no web app in this folder. open the folder that has the package.json.'],
  [/ENOENT|command not found|not found/i, 'a tool this project needs is missing. install the project packages, then try again.']
];

const explain = (tab: TabInfo): string => FRIENDLY.find(([pattern]) => pattern.test(`${tab.message} ${tab.log.join(' ')}`))?.[1] ?? tab.message ?? 'the project stopped before it was ready.';

export const situationOf = (state: ShellState, tab: TabInfo | undefined): Situation => {
  if (state.node.status === NodeStatus.Problem) {
    return Situation.NoNode;
  }
  if (tab?.status === TabStatus.Failed) {
    return Situation.Failed;
  }
  if (tab || state.resuming) {
    return Situation.Opening;
  }

  return state.node.status === NodeStatus.Checking ? Situation.Checking : Situation.Idle;
};

const held: string[] = [];

export const rememberLine = (from: Line['from'], text: string) => void remember(from, text);

export const threadBubbles = () => threadShown().map(bubble);

const bubble = (line: Line) => el('div', { class: `bubble ${line.from}`, text: line.text });

const composerWith = (input: HTMLInputElement, send: () => void, onFace?: () => void) => {
  const arrow = el('button', { class: 'send', html: ARROW, title: 'send' });
  input.addEventListener('input', () => arrow.classList.toggle('ready', input.value.trim().length > 0));
  const face = onFace ? el('button', { class: 'face', title: 'who I think with', on: onFace }) : el('span', { class: 'face' });
  face.setAttribute('type', 'button');
  const form = el('form', { class: 'launch-composer' }, face, input, arrow);
  form.addEventListener('submit', (event) => (event.preventDefault(), send()));

  return form;
};

export const composerOf = (placeholder: string, send: (text: string) => void, onFace?: () => void) => {
  const input = el('input', {}) as HTMLInputElement;
  input.placeholder = placeholder;
  input.setAttribute('aria-label', 'Write to Feego');

  return composerWith(input, () => {
    const text = input.value.trim();
    if (!text) {
      return;
    }
    input.value = '';
    input.dispatchEvent(new Event('input'));
    send(text);
  }, onFace);
};

const choice = (text: string, on: () => void, hint = '') => el('button', { class: 'choice', on }, el('span', { text }), el('span', { class: 'hint', text: hint }));

const DAY_MS = 86_400_000;
const RECENT_FIRST = 6;

const agoOf = (at: number): string => {
  const days = Math.floor((Date.now() - at) / DAY_MS);
  if (days < 1) {
    return 'today';
  }
  if (days === 1) {
    return 'yesterday';
  }

  return days < 14 ? `${days} days ago` : `${Math.floor(days / 7)} weeks ago`;
};

const actionRow = (kind: 'new' | 'open', icon: string, name: string, line: string, on: () => void) =>
  el('button', { class: `action ${kind}`, on }, el('span', { class: 'ico', html: icon }), el('span', { class: 'name', text: name }), el('span', { class: 'sub', text: line }));

const chip = (logo: string, name: string, on: () => void) => el('button', { class: 'chip', on }, el('span', { class: 'logo', html: logo }), el('span', { text: name }));

const designChips = (ports: LaunchPorts) =>
  el('div', { class: 'design' }, el('span', { class: 'label', text: 'bring in a design' }), el('div', { class: 'chips' }, chip(LOGO_FIGMA, 'Figma', () => ports.importDesign(Source.Figma)), chip(LOGO_PENPOT, 'Penpot', () => ports.importDesign(Source.Penpot))));

const forgetMenu = (event: MouseEvent, dir: string, ports: LaunchPorts) => {
  event.preventDefault();
  document.querySelector('.forget-menu')?.remove();
  const menu = el('div', { class: 'forget-menu', style: `left:${event.clientX}px;top:${event.clientY}px` }, el('button', { text: 'remove from the list', on: () => (menu.remove(), ports.forget(dir)) }));
  document.body.append(menu);
  const away = () => (menu.remove(), document.removeEventListener('pointerdown', away, true));
  setTimeout(() => document.addEventListener('pointerdown', away, true));
};

const recentRows = (recents: RecentInfo[], ports: LaunchPorts) => {
  const letters = abbreviations(recents.map((recent) => recent.name));
  const rows = recents.map((recent, at) => {
    const row = el('button', { class: `row${recent.exists ? '' : ' gone'}`, on: () => recent.exists && ports.openDir(recent.dir) }, el('span', { class: 'ico', html: ICON_FOLDER_OPEN }), el('span', { class: 'name', text: recent.name }), el('span', { class: 'when', text: recent.exists ? agoOf(recent.at) : 'not found' }));
    row.title = letters[at];
    row.addEventListener('contextmenu', (event) => forgetMenu(event, recent.dir, ports));
    if (at >= RECENT_FIRST) {
      row.classList.add('extra');
    }

    return row;
  });
  const more = recents.length > RECENT_FIRST ? [el('button', { class: 'more', text: 'all projects', on: () => document.querySelector('.recents')?.classList.add('all') })] : [];

  return el('div', { class: 'recents' }, ...rows, ...more);
};

const recentChoices = (recents: RecentInfo[], ports: LaunchPorts) => recents.slice(0, RECENTS_SHOWN).map((recent) => choice(recent.name, () => ports.openDir(recent.dir), 'recent'));

const stageOf = (title: string, line: string) => {
  const canvas = document.createElement('canvas');
  const ratio = window.devicePixelRatio || 1;
  const grid = gridFor(STAGE_WIDTH, ratio);
  const size = canvasSize(grid);
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.style.cssText = `width:${size.width / ratio}px;height:${size.height / ratio}px`;
  const start = performance.now();
  const timer = setInterval(() => (canvas.isConnected ? drawFeego(canvas, (performance.now() - start) / SECOND_MS, grid) : clearInterval(timer)), TICK_MS);
  drawFeego(canvas, 0, grid);

  return el('div', { class: 'launch-stage' }, canvas, el('div', { class: TITLE_ROW, text: title }), el('div', { class: 'launch-line', text: line }));
};

export const projectRail = (state: ShellState, ports: LaunchPorts): View => ({ key: `rail:${state.active}:${state.tabs.length}:${state.email ?? ''}`, build: () => el('div', { class: 'launch rail-only' }, launchRail(state, ports)) });

export const launchRail = (state: ShellState, ports: LaunchPorts) => {
  const letters = abbreviations(state.tabs.map((tab) => tab.name));
  const tiles = state.tabs.map((tab, at) => {
    const dot = tab.status === TabStatus.Failed ? [el('span', { class: 'dot failed' })] : [];

    return el('button', { class: `tile${tab.id === state.active ? ' on' : ''}`, title: tab.name, testid: 'rail-project', on: () => ports.switchTab(tab.id) }, letters[at], ...dot);
  });
  const open = state.tabs.some((tab) => tab.status === TabStatus.Ready && tab.id === state.active);
  const add = state.tabs.length > 0 ? [el('button', { class: 'add', text: '+', testid: 'rail-add', title: open ? 'projects and new product' : 'open a folder', on: open ? ports.home : ports.pickFolder })] : [];
  const face = el('button', { class: `me${state.email ? '' : ' quiet'}`, title: state.email ?? 'account and settings', testid: 'rail-account', html: state.email ? undefined : ICON_USER, text: state.email ? state.email[0].toUpperCase() : undefined, on: ports.account });

  return el('nav', { class: 'launch-rail' }, el('div', { class: 'logo', html: LOGO_FEEGA }), el('div', { class: 'tiles' }, ...tiles, ...add), face);
};

const toEnd = (log: HTMLElement) => log.lastElementChild?.scrollIntoView({ block: 'end' });

const say = (log: HTMLElement, text: string) => {
  log.append(bubble(remember('feego', text)));
  toEnd(log);
};

const run = (log: HTMLElement, ports: LaunchPorts, step: Step) => {
  say(log, ACTIONS[step.action].line(step));
  ACTIONS[step.action].run(ports.act, step);
};

const pickRows = (log: HTMLElement, ports: LaunchPorts, steps: Step[]) => {
  const rows = steps.map((step) => el('button', { class: 'row pick', on: () => run(log, ports, step) }, el('span', { class: 'ico', html: ICON_FOLDER_OPEN }), el('span', { class: 'name', text: step.label })));
  log.append(el('div', { class: 'recents' }, ...rows));
};

const CREDITS_ID = 'feega';
const CREDITS_LABEL = 'Feega credits';
const MORE_LABEL = 'more';

let agentPicked: string | null = null;

enum Retry {
  Allowed = 'allowed',
  Spent = 'spent'
}

const agentRow = (mark: HTMLElement, label: string, on: () => void, hint = '') =>
  el('button', { class: 'row pick', on }, mark, el('span', { class: 'name', text: label }), el('span', { class: 'when', text: hint }));

const chooseAgent = (ports: LaunchPorts, agent: { id: string; label: string }, text: string | null, state: ShellState, log: HTMLElement) => {
  agentPicked = agent.id;
  ports.chooseAgent(agent.id);
  say(log, `${agent.label}. I will use it from now on.`);
  if (text !== null) {
    void askAgent(ports, text, candidatesOf(state), log, Retry.Allowed);
  }
};

const chooseCredits = (ports: LaunchPorts, state: ShellState, log: HTMLElement) => {
  if (!state.email) {
    say(log, 'sign in to Feega first, then choose the credits again.');
    ports.signIn();
    return;
  }
  agentPicked = CREDITS_ID;
  ports.chooseAgent(CREDITS_ID);
  say(log, `${CREDITS_LABEL}. I will use them inside your projects.`);
};

const sayMore = (state: ShellState, log: HTMLElement) => {
  say(log, 'install one in a terminal and I will find it by myself. these work with me:');
  log.append(el('div', { class: 'recents' }, ...state.moreAgents.map((agent) => el('div', { class: 'row gone' }, markOf(agent.id, agent.label), el('span', { class: 'name', text: agent.label }), el('span', { class: 'when', text: agent.install })))));
  toEnd(log);
};

const offerAgents = (state: ShellState, ports: LaunchPorts, text: string | null, log: HTMLElement) => {
  say(log, state.agents.length === 0 ? 'no coding agent found on this computer. who should I think with?' : 'who should I think with?');
  const rows = state.agents.map((agent) => agentRow(markOf(agent.id, agent.label), agent.label, () => chooseAgent(ports, agent, text, state, log)));
  rows.push(agentRow(markOf(CREDITS_ID, CREDITS_LABEL), CREDITS_LABEL, () => chooseCredits(ports, state, log), state.email ? '' : 'sign in'));
  rows.push(agentRow(el('span', { class: 'mark initial', text: '+' }), MORE_LABEL, () => sayMore(state, log)));
  log.append(el('div', { class: 'recents' }, ...rows));
  toEnd(log);
};

const converse = async (state: ShellState, ports: LaunchPorts, text: string, log: HTMLElement) => {
  const candidates = candidatesOf(state);
  const outcome = matchIntent(text, candidates);
  if (outcome.kind === 'do') {
    run(log, ports, outcome.step);
    return;
  }
  if (outcome.kind === 'pick') {
    say(log, 'which one?');
    pickRows(log, ports, outcome.steps);
    return;
  }
  const chosen = state.agent ?? agentPicked;
  if (chosen === null || (chosen === CREDITS_ID && state.agents.length === 0)) {
    offerAgents(state, ports, text, log);
    return;
  }
  await askAgent(ports, text, candidates, log, Retry.Allowed);
};

const askAgent = async (ports: LaunchPorts, text: string, candidates: Candidate[], log: HTMLElement, retry: Retry): Promise<void> => {
  const outcome = ports.askAgent ? await ports.askAgent(text, agentBrief(candidates)) : NO_ANSWER;
  if (outcome.kind === 'signed-out' && retry === Retry.Allowed) {
    say(log, `${outcome.label} is installed but not signed in. opening its sign in.`);
    if (await ports.signInAgent()) {
      say(log, 'signed in.');
      return askAgent(ports, text, candidates, log, Retry.Spent);
    }
    say(log, `${outcome.label} did not sign in. sign in to it in a terminal, then write to me again.`);
    return;
  }
  const reply = outcome.kind === 'reply' ? parseAgentReply(outcome.text, candidates) : null;
  if (reply?.kind === 'do') {
    run(log, ports, reply.step);
    return;
  }
  if (reply?.kind === 'say') {
    say(log, reply.text);
    return;
  }
  say(log, UNANSWERED);
};

const sayings = (state: ShellState, tab: TabInfo | undefined, situation: Situation, ports: LaunchPorts): HTMLElement[] => {
  const name = tab?.name ?? state.resuming ?? '';
  if (situation === Situation.Opening) {
    return [el('div', { class: 'bubble feego', text: `opening ${name}. you can write to me meanwhile, I will pass it on once it is open.` })];
  }
  if (situation === Situation.Failed) {
    return [
      el('div', { class: 'bubble feego', text: `${name} did not start. ${explain(tab!)}` }),
      el('div', { class: 'choices' }, choice('try again', () => ports.retry(tab!.id)), choice('close it', () => ports.close(tab!.id)), choice('open another folder', ports.pickFolder), ...recentChoices(state.recents.filter((recent) => recent.dir !== tab!.dir), ports))
    ];
  }
  if (situation === Situation.NoNode) {
    return [el('div', { class: 'bubble feego', text: state.node.message || 'Feega needs Node.js to run your project.' }), el('div', { class: 'choices' }, choice('install Node.js', ports.installNode), choice('check again', ports.checkNode))];
  }
  if (situation === Situation.Checking) {
    return [el('div', { class: 'bubble feego', text: 'one moment, checking that Node.js is here.' })];
  }
  const lines: HTMLElement[] = [];
  const actions = [];
  if (state.newApp) {
    actions.push(actionRow('new', ICON_NEW, 'new product', 'tell me the idea', ports.newApp));
  }
  actions.push(actionRow('open', ICON_FOLDER_OPEN, 'open a folder', 'on this computer', ports.pickFolder));
  lines.push(el('div', { class: 'actions' }, ...actions), designChips(ports));
  const shown = state.recents;
  if (shown.length > 0 || state.email) {
    lines.push(el('div', { class: 'recent-label', text: 'recent' }));
  }
  if (state.email) {
    lines.push(el('button', { class: 'row', on: ports.cloud }, el('span', { class: 'ico', html: ICON_CLOUD }), el('span', { class: 'name', text: 'cloud projects' }), el('span', { class: 'when', text: 'on feega.app' })));
  }
  if (shown.length > 0) {
    lines.push(recentRows(shown, ports));
  }
  if (!state.email) {
    lines.push(el('div', { class: 'quiet', text: 'signing in is optional. it adds cloud projects and sync.' }));
  }

  return lines;
};

const stageLine = (situation: Situation, tab: TabInfo | undefined) => {
  if (situation === Situation.Opening) {
    return tab?.message ?? 'getting ready';
  }

  return situation === Situation.Idle ? 'your page will be here' : '';
};

const titleOf = (state: ShellState, tab: TabInfo | undefined, situation: Situation) => (situation === Situation.Idle || situation === Situation.Checking || situation === Situation.NoNode ? '' : (tab?.name ?? state.resuming ?? ''));

const flush = (state: ShellState, ports: LaunchPorts) => {
  const tab = state.tabs.find((one) => one.id === state.active) ?? state.tabs.find((one) => one.status !== TabStatus.Ready);
  if (!tab) {
    return;
  }
  held.splice(0).forEach((text) => ports.queueAsk(tab.id, text));
};

export const launchView = (state: ShellState, ports: LaunchPorts): View => {
  const tab = state.tabs.find((one) => one.id === state.active) ?? state.tabs[0];
  const situation = situationOf(state, tab);

  return {
    key: `launch:${situation}:${tab?.id ?? ''}:${state.email ? 'in' : 'out'}:${state.recents.length}`,
    build: () => {
      flush(state, ports);
      const log = el('div', { class: 'launch-log' }, ...threadBubbles());
      const input = el('input', {}) as HTMLInputElement;
      input.placeholder = situation === Situation.Opening ? `write to Feego while ${tab?.name ?? state.resuming ?? 'it'} opens` : 'ask Feego';
      input.setAttribute('aria-label', 'Write to Feego');
      const send = () => {
        const text = input.value.trim();
        if (!text) {
          return;
        }
        input.value = '';
        log.append(bubble(remember('you', text)));
        if (situation === Situation.Opening) {
          tab ? ports.queueAsk(tab.id, text) : held.push(text);
          log.append(bubble(remember('feego', 'got it. It will be in my chat when the project is open.')));
          return;
        }
        if (situation === Situation.Idle) {
          void converse(state, ports, text, log);
          return;
        }
        log.append(bubble(remember('feego', 'pick a project first, then I can work on it.')));
      };
      const form = composerWith(input, send, situation === Situation.Idle ? () => offerAgents(state, ports, null, log) : undefined);
      const header = el('div', { class: 'launch-head' }, el('span', { class: 'launch-name', text: situation === Situation.Idle ? ASK : titleOf(state, tab, situation) || 'Feega' }));
      const chat = el('section', { class: 'launch-chat' }, header, el('div', { class: 'launch-scroll' }, ...sayings(state, tab, situation, ports), log), form);
      const top = el('div', { class: 'launch-top' });

      return el('div', { class: 'launch' }, launchRail(state, ports), chat, top, stageOf(titleOf(state, tab, situation), stageLine(situation, tab)));
    },
    patch: (root) => {
      flush(state, ports);
      const line = root.querySelector('.launch-line');
      if (line) {
        line.textContent = stageLine(situation, tab);
      }
    }
  };
};
