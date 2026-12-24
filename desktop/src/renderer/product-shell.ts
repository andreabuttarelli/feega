import { el, type View } from '../../../packages/home-ui/src/dom';
import type { Flow } from '../../../packages/home-ui/src/new-project/flow';
import { EXAMPLES } from '../../../packages/home-ui/src/new-project/fixtures';
import { Moment } from '../../../packages/home-ui/src/new-project/machine';
import { ImportProblem, Source } from '../../../packages/home-ui/src/new-project/model';
import type { ShellState } from '../main/types';
import { problemSay, sayOf } from './idea';
import { composerOf, launchRail, rememberLine, threadBubbles, type LaunchPorts } from './launch-shell';
import { LOGO_FIGMA, LOGO_PENPOT } from './launch-icons';
import { optionsCard } from './options-card';
import { threadLines } from './thread';
import { Order, saidOf } from './product-say';

const TITLE = 'new product';
const BACK_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>';
const PLACEHOLDER = 'ask Feego';
const HELD_REPLY = 'noted. it will be my next message to the project once it is open.';
const OPTIONS_LINE = 'options. you can also say it in words, like "make it in Next".';
const ESCAPE = 'Escape';
const EXAMPLES_SHOWN = 4;
const FOCUS_DELAY_MS = 60;

type Tool = Source.Figma | Source.Penpot;

const TOOLS: { source: Tool; name: string; logo: string }[] = [
  { source: Source.Figma, name: 'Figma', logo: LOGO_FIGMA },
  { source: Source.Penpot, name: 'Penpot', logo: LOGO_PENPOT }
];

const bubble = (from: 'feego' | 'you', text: string) => el('div', { class: `bubble ${from}`, text });

const fillPill = (chat: HTMLElement, text: string) => {
  const input = chat.querySelector('.launch-composer input') as HTMLInputElement;
  input.value = text;
  input.dispatchEvent(new Event('input'));
  input.focus();
};

const chipsOf = (flow: Flow, chat: () => HTMLElement) => {
  const row = el('div', { class: 'ask-chips' });
  const examples = EXAMPLES.slice(0, EXAMPLES_SHOWN).map((example) => el('button', { class: 'ask-chip', text: example.label, on: () => fillPill(chat(), example.request) }));
  const tools = TOOLS.map((tool) => {
    const chosen = () => flow.state().source === tool.source;

    return el('button', { class: 'ask-chip tool', on: () => flow.pick(chosen() ? Source.NewLook : tool.source) }, el('span', { class: 'logo', html: tool.logo }), el('span', { text: tool.name }));
  });
  const draw = () => {
    const { source, moment } = flow.state();
    row.hidden = moment !== Moment.Ask;
    tools.forEach((chip, at) => chip.classList.toggle('on', source === TOOLS[at].source));
  };
  row.append(...examples, ...tools);
  flow.watch(draw);
  draw();

  return row;
};

const menuOf = (rows: { label: string; on: () => void }[]) => {
  const menu = el('div', { class: 'face-menu' }, ...rows.map((row) => el('button', { class: 'face-row', text: row.label, on: () => (menu.remove(), row.on()) })));

  return menu;
};

export const productView = (state: ShellState, ports: LaunchPorts, flow: Flow, stage: View): View => ({
  key: 'product',
  build: () => {
    const log = el('div', { class: 'launch-log' }, ...threadBubbles());
    const line = bubble('feego', sayOf(flow.state()));
    let shown = line.textContent;
    let sent = false;
    let problemShown: ImportProblem | null = null;
    flow.watch(() => {
      const state = flow.state();
      if (state.problem !== problemShown) {
        problemShown = state.problem;
        state.problem && explain(state.problem);
      }
      const next = sayOf(state);
      if (next === shown) {
        return;
      }
      shown = next;
      if (state.problem) {
        return;
      }
      sent ? log.append(bubble('feego', next)) : (line.textContent = next);
    });
    const explain = (problem: ImportProblem) => {
      const { text, button } = problemSay(problem);
      reply(text);
      button && log.append(el('div', { class: 'ask-chips' }, el('button', { class: 'ask-chip connect', text: button, on: () => void ports.connectFigma() })));
    };
    const reply = (text: string) => {
      rememberLine('feego', text);
      log.append(bubble('feego', text));
    };
    const send = (text: string) => {
      sent = true;
      rememberLine('you', text);
      log.append(bubble('you', text));
      ports.threadNow(threadLines());
      const said = saidOf(flow.state(), text);
      if (said.order === Order.Hold) {
        ports.holdNewAsk(said.text);
        reply(HELD_REPLY);
        return;
      }
      if (said.order === Order.More) {
        flow.looks.more();
      }
      if (said.order === Order.Pick) {
        flow.looks.pick(said.slot);
      }
      if (said.order === Order.Choose) {
        flow.looks.choose();
      }
      if (said.order === Order.Change) {
        flow.looks.change(said.slot, said.words);
      }
      if (said.order === Order.Request) {
        dropOptions();
        flow.start(said.text);
      }
      if (said.order === Order.Design) {
        dropOptions();
        flow.pick(said.source, said.link);
        flow.start(said.text || `${said.source} design`);
      }
      if (said.order === Order.Source) {
        flow.pick(said.source);
      }
      if (said.order === Order.NeedLink) {
        reply(sayOf(flow.state()));
      }
      if (said.order === Order.Options) {
        showOptions();
      }
    };
    const optionNodes: HTMLElement[] = [];
    const dropOptions = () => optionNodes.splice(0).forEach((node) => node.remove());
    const showOptions = () => {
      dropOptions();
      const card = optionsCard(flow);
      reply(OPTIONS_LINE);
      optionNodes.push(log.lastElementChild as HTMLElement, card);
      log.append(card);
      log.lastElementChild?.scrollIntoView({ block: 'end' });
    };
    const faceMenu = () => {
      const open = chat.querySelector('.face-menu');
      if (open) {
        open.remove();
        return;
      }
      const menu = menuOf([{ label: 'options', on: showOptions }]);
      chat.append(menu);
      const away = (event: Event) => {
        if (!(event.target as HTMLElement).closest('.face-menu, .face')) {
          menu.remove();
        }
        if (!menu.isConnected) {
          document.removeEventListener('pointerdown', away, true);
        }
      };
      document.addEventListener('pointerdown', away, true);
    };
    const back = el('button', { class: 'product-back', html: BACK_ICON, title: 'back', on: ports.leave });
    const head = el('div', { class: 'launch-head' }, back, el('span', { class: 'launch-name', text: TITLE }));
    const chat = el('section', { class: 'launch-chat' }, head, el('div', { class: 'launch-scroll' }, line, chipsOf(flow, () => chat), log), composerOf(PLACEHOLDER, send, faceMenu));
    const surface = el('div', { class: 'product-stage' }, stage.build());
    const leaveOnEscape = (event: KeyboardEvent) => {
      if (!chat.isConnected) {
        document.removeEventListener('keydown', leaveOnEscape);
        return;
      }
      if (event.key !== ESCAPE) {
        return;
      }
      const menu = chat.querySelector('.face-menu');
      menu ? menu.remove() : ports.leave();
    };
    document.addEventListener('keydown', leaveOnEscape);
    setTimeout(() => (chat.querySelector('.launch-composer input') as HTMLInputElement | null)?.focus(), FOCUS_DELAY_MS);

    return el('div', { class: 'launch product' }, launchRail(state, ports), chat, el('div', { class: 'launch-top' }), surface);
  },
  patch: () => undefined
});
