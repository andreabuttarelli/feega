import { el, type View } from '../../../packages/home-ui/src/dom';
import { canvasSize, drawFeego, gridFor } from '../../../inspect/src/webview/pixel-feego';
import { NodeStatus, type RecentInfo, type ShellState, type TabInfo, TabStatus } from '../main/types';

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
  signIn: () => void;
  cloud: () => void;
  retry: (tab: string) => void;
  close: (tab: string) => void;
  installNode: () => void;
  checkNode: () => void;
  queueAsk: (tab: string, text: string) => void;
};

type Line = { from: 'feego' | 'you'; text: string };

const RECENTS_SHOWN = 4;
const STAGE_WIDTH = 300;
const TICK_MS = 100;
const SECOND_MS = 1000;
const TITLE_ROW = 'launch-title';

const FRIENDLY: [RegExp, string][] = [
  [/EADDRINUSE|address already in use/i, 'Another program is using the port this project asks for. Close it, then try again.'],
  [/no web app/i, 'There is no web app in this folder. Open the folder that has the package.json.'],
  [/ENOENT|command not found|not found/i, 'A tool this project needs is missing. Install the project packages, then try again.']
];

const explain = (tab: TabInfo): string => FRIENDLY.find(([pattern]) => pattern.test(`${tab.message} ${tab.log.join(' ')}`))?.[1] ?? tab.message ?? 'The project stopped before it was ready.';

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
const thread: Line[] = [];

const bubble = (line: Line) => el('div', { class: `bubble ${line.from}`, text: line.text });

const choice = (text: string, on: () => void, hint = '') => el('button', { class: 'choice', on }, el('span', { text }), el('span', { class: 'hint', text: hint }));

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

const sayings = (state: ShellState, tab: TabInfo | undefined, situation: Situation, ports: LaunchPorts): HTMLElement[] => {
  const name = tab?.name ?? state.resuming ?? '';
  if (situation === Situation.Opening) {
    return [el('div', { class: 'bubble feego', text: `Opening ${name}. You can write to me meanwhile, I will pass it on once it is open.` })];
  }
  if (situation === Situation.Failed) {
    return [
      el('div', { class: 'bubble feego', text: `${name} did not start. ${explain(tab!)}` }),
      el('div', { class: 'choices' }, choice('try again', () => ports.retry(tab!.id)), choice('close it', () => ports.close(tab!.id)), choice('open another folder', ports.pickFolder), ...recentChoices(state.recents.filter((recent) => recent.dir !== tab!.dir), ports))
    ];
  }
  if (situation === Situation.NoNode) {
    return [el('div', { class: 'bubble feego', text: state.node.message || 'Feega needs Node.js to run your project.' }), el('div', { class: 'choices' }, choice('install node.js', ports.installNode), choice('check again', ports.checkNode))];
  }
  if (situation === Situation.Checking) {
    return [el('div', { class: 'bubble feego', text: 'One moment, checking that Node.js is here.' })];
  }
  const choices = [choice('open a folder', ports.pickFolder, 'a project on this computer')];
  if (state.newApp) {
    choices.push(choice('make a new app', ports.newApp));
  }
  if (state.email) {
    choices.push(choice('a Cloud project', ports.cloud));
  }
  choices.push(...recentChoices(state.recents, ports));
  const lines = [el('div', { class: 'bubble feego', text: 'Hi, I am Feego. What do you want to open?' }), el('div', { class: 'choices' }, ...choices)];
  if (!state.email) {
    lines.push(el('div', { class: 'quiet', text: 'Signing in is optional. It adds Cloud projects and sync.' }));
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
  const tab = state.tabs.find((one) => one.id === state.active) ?? state.tabs[0];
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
      const log = el('div', { class: 'launch-log' }, ...thread.map(bubble));
      const input = el('input', {}) as HTMLInputElement;
      input.placeholder = situation === Situation.Opening ? `Write to Feego while ${tab?.name ?? state.resuming ?? 'it'} opens` : 'Write to Feego';
      input.setAttribute('aria-label', 'Write to Feego');
      const send = () => {
        const text = input.value.trim();
        if (!text) {
          return;
        }
        input.value = '';
        thread.push({ from: 'you', text });
        log.append(bubble({ from: 'you', text }));
        if (situation === Situation.Opening) {
          tab ? ports.queueAsk(tab.id, text) : held.push(text);
          const reply: Line = { from: 'feego', text: 'Got it. It will be in my chat when the project is open.' };
          thread.push(reply);
          log.append(bubble(reply));
          return;
        }
        const reply: Line = { from: 'feego', text: 'Pick a project first, then I can work on it.' };
        thread.push(reply);
        log.append(bubble(reply));
      };
      const form = el('form', { class: 'launch-composer' }, input, el('button', { class: 'send', text: 'send' }));
      form.addEventListener('submit', (event) => (event.preventDefault(), send()));
      const header = el('div', { class: 'launch-head' }, el('span', { class: 'launch-name', text: titleOf(state, tab, situation) || 'feega' }));
      const chat = el('section', { class: 'launch-chat' }, header, el('div', { class: 'launch-scroll' }, ...sayings(state, tab, situation, ports), log), form);
      const top = el('div', { class: 'launch-top' });

      return el('div', { class: 'launch' }, chat, top, stageOf(titleOf(state, tab, situation), stageLine(situation, tab)));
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
