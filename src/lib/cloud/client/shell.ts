import { byId, shellHost, shellRoot } from './root';
import { Layout, layoutOf } from './phone';
import { el, pill } from '../../../../packages/home-ui/src/dom';
import type { Refusal } from './account';
import { ACCESS_EVENT, BootView, bootViewOf, OPENING_EVENT, PHASE_EVENT } from './boot-view';

const GIVE_ACCESS = 'Give Feega access to your repos';

let phase = '';
let refused: Refusal | null = null;

const inProject = () => bootViewOf(phase) === BootView.Ready;
const link = (url: string) => () => window.open(url, '_blank', 'noopener');

const fitLayout = () => shellHost().classList.toggle('phone', layoutOf(window.innerWidth) === Layout.Phone);

const showProject = () => {
  byId('project').hidden = !inProject();
};

const renderRefusal = () => {
  shellRoot().querySelector('.update-notice')?.remove();
  if (!refused?.installUrl || !inProject()) {
    return;
  }

  const notice = refused;
  const installUrl = refused.installUrl;
  const later = () => {
    refused = null;
    renderRefusal();
  };
  shellRoot().append(el('div', { class: 'update-notice', role: 'status' }, el('div', { class: 'copy' }, el('div', { class: 'title', text: GIVE_ACCESS }), el('div', { class: 'body', text: notice.error })), el('div', { class: 'actions' }, pill('give access', 'primary small', link(installUrl)), pill('later', 'outline small', later))));
};

window.addEventListener(OPENING_EVENT, () => {
  refused = null;
});

window.addEventListener(ACCESS_EVENT, (event) => {
  refused = (event as CustomEvent<Refusal>).detail;
  renderRefusal();
});

window.addEventListener(PHASE_EVENT, (event) => {
  phase = (event as CustomEvent<string>).detail;
  showProject();
  renderRefusal();
});

window.addEventListener('resize', fitLayout);
fitLayout();
