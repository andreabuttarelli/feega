import { el, type View } from '../../../packages/home-ui/src/dom';
import type { Flow } from '../../../packages/home-ui/src/new-project/flow';
import type { ShellState } from '../main/types';
import { sayOf } from './idea';
import { composerOf, launchRail, rememberLine, threadBubbles, type LaunchPorts } from './launch-shell';
import { threadLines } from './thread';
import { Order, saidOf } from './product-say';

const TITLE = 'new product';
const BACK_ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3 5 8l5 5"/></svg>';
const PLACEHOLDER = 'ask Feego';
const HELD_REPLY = 'noted. it will be my next message to the project once it is open.';

const bubble = (from: 'feego' | 'you', text: string) => el('div', { class: `bubble ${from}`, text });

export const productView = (state: ShellState, ports: LaunchPorts, flow: Flow, stage: View): View => ({
  key: 'product',
  build: () => {
    const log = el('div', { class: 'launch-log' }, ...threadBubbles());
    const line = bubble('feego', sayOf(flow.state()));
    flow.watch(() => {
      line.textContent = sayOf(flow.state());
    });
    const reply = (text: string) => {
      rememberLine('feego', text);
      log.append(bubble('feego', text));
    };
    const send = (text: string) => {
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
        flow.start(said.text);
      }
    };
    const back = el('button', { class: 'product-back', html: BACK_ICON, title: 'back', on: ports.leave });
    const head = el('div', { class: 'launch-head' }, back, el('span', { class: 'launch-name', text: TITLE }));
    const chat = el('section', { class: 'launch-chat' }, head, el('div', { class: 'launch-scroll' }, line, log), composerOf(PLACEHOLDER, send));
    const surface = el('div', { class: 'product-stage' }, stage.build());

    return el('div', { class: 'launch product' }, launchRail(state, ports), chat, el('div', { class: 'launch-top' }), surface);
  },
  patch: () => undefined
});
