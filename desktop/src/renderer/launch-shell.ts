import { el, type View } from '../../../packages/home-ui/src/dom';
import { abbreviations } from '../../../inspect/src/webview/project-menu';
import { ICON_USER, LOGO_FEEGA } from './launch-icons';
import { remember, threadShown, type Line } from './thread';
import { NodeStatus, type ShellState, type TabInfo, TabStatus } from '../main/types';

export enum Situation {
  Open = 'open',
  Failed = 'failed',
  NoNode = 'no-node'
}

export type LaunchPorts = {
  pickFolder: () => void;
  retry: (tab: string) => void;
  close: (tab: string) => void;
  installNode: () => void;
  checkNode: () => void;
  leave: () => void;
  holdNewAsk: (text: string) => void;
  threadNow: (lines: Line[]) => void;
  switchTab: (tab: string) => void;
  home: () => void;
  account: () => void;
  connectFigma: () => Promise<void>;
};

const ARROW = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>';

const FRIENDLY: [RegExp, string][] = [
  [/EADDRINUSE|address already in use/i, 'another program is using the port this project asks for. close it, then try again.'],
  [/no web app/i, 'there is no web app in this folder. open the folder that has the package.json.'],
  [/ENOENT|command not found|not found/i, 'a tool this project needs is missing. install the project packages, then try again.']
];

const OWN_WORDS = /^(?:Feega|The editor) keeps /;
const STOPPED = 'it stopped before it was ready.';

const explain = (tab: TabInfo): string => FRIENDLY.find(([pattern]) => pattern.test(`${tab.message} ${tab.log.join(' ')}`))?.[1] ?? (OWN_WORDS.test(tab.message) ? tab.message : STOPPED);

export const situationOf = (state: ShellState): Situation => {
  if (state.node.status === NodeStatus.Problem) {
    return Situation.NoNode;
  }

  return state.tabs.find((tab) => tab.id === state.active)?.status === TabStatus.Failed ? Situation.Failed : Situation.Open;
};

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

const tileMark = (state: ShellState) => state.tabs.map((tab) => `${tab.id}${tab.name}${tab.status === TabStatus.Failed}`).join();

export const projectRail = (state: ShellState, ports: LaunchPorts): View => ({
  key: `rail:${state.active}:${tileMark(state)}:${state.email ?? ''}`,
  build: () => el('div', { class: 'launch' }, launchRail(state, ports), el('section', { class: 'launch-chat' }), el('div', { class: 'launch-top' }), el('div', { class: 'launch-stage' }))
});

export const launchRail = (state: ShellState, ports: LaunchPorts) => {
  const letters = abbreviations(state.tabs.map((tab) => tab.name));
  const tiles = state.tabs.map((tab, at) => {
    const dot = tab.status === TabStatus.Failed ? [el('span', { class: 'dot failed' })] : [];

    return el('button', { class: `tile${tab.id === state.active ? ' on' : ''}`, title: tab.name, testid: 'rail-project', on: () => ports.switchTab(tab.id) }, letters[at], ...dot);
  });
  const add = state.tabs.length > 0 ? [el('button', { class: `add${state.active === null ? ' on' : ''}`, text: '+', testid: 'rail-add', title: 'projects and new product', on: ports.home })] : [];
  const face = el('button', { class: `me${state.email ? '' : ' quiet'}`, title: state.email ?? 'account and settings', testid: 'rail-account', html: state.email ? undefined : ICON_USER, text: state.email ? state.email[0].toUpperCase() : undefined, on: ports.account });

  return el('nav', { class: 'launch-rail' }, el('div', { class: 'logo', html: LOGO_FEEGA }), el('div', { class: 'tiles' }, ...tiles, ...add), face);
};

const sayings = (state: ShellState, tab: TabInfo | undefined, situation: Situation, ports: LaunchPorts): HTMLElement[] => {
  if (situation === Situation.NoNode) {
    return [el('div', { class: 'bubble feego', text: state.node.message || 'Feega needs Node.js to run your project.' }), el('div', { class: 'choices' }, choice('install Node.js', ports.installNode), choice('check again', ports.checkNode))];
  }

  return [
    el('div', { class: 'bubble feego', text: `${tab!.name} did not start. ${explain(tab!)}` }),
    el('div', { class: 'choices' }, choice('try again', () => ports.retry(tab!.id)), choice('close it', () => ports.close(tab!.id)), choice('open another folder', ports.pickFolder))
  ];
};

export const launchView = (state: ShellState, ports: LaunchPorts, situation: Situation.NoNode | Situation.Failed): View => {
  const tab = state.tabs.find((one) => one.id === state.active);

  return {
    key: `launch:${situation}:${tab?.id ?? ''}:${tileMark(state)}`,
    build: () => {
      const header = el('div', { class: 'launch-head' }, el('span', { class: 'launch-name', text: tab?.name ?? 'Feega' }));
      const chat = el('section', { class: 'launch-chat' }, header, el('div', { class: 'launch-scroll' }, ...sayings(state, tab, situation, ports)));

      return el('div', { class: 'launch' }, launchRail(state, ports), chat, el('div', { class: 'launch-top' }), el('div', { class: 'launch-stage' }));
    }
  };
};
