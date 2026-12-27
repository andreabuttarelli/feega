import { webShell } from './shell';
import type { WebState } from './view';

const STATE_PATH = '/app/bridge/state';

const load = async (): Promise<WebState> => (await fetch(STATE_PATH, { credentials: 'same-origin' })).json();

(window as unknown as { feegaDesktop: unknown }).feegaDesktop = webShell({ load, go: (path) => location.assign(path) });
