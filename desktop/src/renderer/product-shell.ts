import { el, type View } from '../../../packages/home-ui/src/dom';
import type { Flow } from '../../../packages/home-ui/src/new-project/flow';
import type { ShellState } from '../main/types';
import { sayOf } from './idea';
import { launchRail, type LaunchPorts } from './launch-shell';

const TITLE = 'new product';
const LEAVE = 'back to start';

export const productView = (state: ShellState, ports: LaunchPorts, flow: Flow, stage: View): View => ({
  key: 'product',
  build: () => {
    const line = el('div', { class: 'bubble feego', text: sayOf(flow.state()) });
    flow.watch(() => {
      line.textContent = sayOf(flow.state());
    });
    const leave = el('button', { class: 'choice leave', on: ports.leave }, el('span', { text: LEAVE }));
    const chat = el('section', { class: 'launch-chat' }, el('div', { class: 'launch-head' }, el('span', { class: 'launch-name', text: TITLE })), el('div', { class: 'launch-scroll' }, line), el('div', { class: 'product-foot' }, leave));
    const surface = el('div', { class: 'product-stage' }, stage.build());

    return el('div', { class: 'launch product' }, launchRail(state, ports), chat, el('div', { class: 'launch-top' }), surface);
  },
  patch: () => undefined
});
