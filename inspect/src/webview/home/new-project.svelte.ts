import { AiState } from '../../messages';
import { chatState } from '../ai-state.svelte';
import { desktopShell } from '../host';
import { DeskAct } from '../project-menu';
import { BringKind, Taken, type BringAsk, type FirstMessage } from './bring';
import { addressOf } from './repo-address';
import { hostPorts } from './product/new-project-ports';

export enum Where {
  Folder = 'folder',
  Asking = 'asking',
  Repository = 'repository'
}

export enum Making {
  App = 'app',
  Design = 'design'
}

type Repository = { name: string; url: string } | { name: string; dir: string };

type Start = { on: boolean; making: Making; name: string; where: Where; parent: string; folder: string; address: string; repository: Repository | null; line: string; problem: string; running: AbortController | null; held: Pick<FirstMessage, 'images' | 'files'>; turn: number };

const NOTHING_HELD = { images: [], files: [] };
const ARRIVAL_MS = 3000;
const PICKED_NAME = /[^\\/]+$/;
const STARTING = 'setting up the project';
const CLONING = 'cloning the repository';
const PROGRESS = /\d%/;
const CANCELLING = 'cancelling';

const bridge = desktopShell?.home;

export const start = $state<Start>({ on: false, making: Making.App, name: '', where: Where.Folder, parent: '', folder: '', address: '', repository: null, line: '', problem: '', running: null, held: NOTHING_HELD, turn: 0 });

export const typed = Object.assign(chatState(), { state: AiState.Ready, images: true });

const filled = (on: boolean) => bridge?.fills?.(on);

export function openStart(): void {
  if (start.on) {
    return;
  }
  Object.assign(start, { on: true, problem: '' });
  filled(true);
}

export function closeStart(): void {
  start.on = false;
  filled(false);
}

export function leaveStart(): void {
  if (start.running) {
    start.running.abort();
    start.line = CANCELLING;
    return;
  }
  closeStart();
  desktopShell?.desk?.act(DeskAct.Back);
}

export async function findFolder(text: string): Promise<void> {
  start.folder = (await bridge?.product.freeFolder(start.parent, text)) ?? '';
}

export async function pickPlace(): Promise<void> {
  start.parent = (await bridge?.product.pickParent()) ?? start.parent;
}

export function useAddress(): void {
  const address = addressOf(start.address);
  if (!address.ok) {
    start.problem = address.reason;
    return;
  }
  Object.assign(start, { problem: '', where: Where.Repository, repository: { name: address.name, url: address.url } });
}

export async function pickRepository(): Promise<void> {
  const dir = await bridge?.product.pickParent();
  if (dir) {
    Object.assign(start, { problem: '', where: Where.Repository, repository: { name: dir.match(PICKED_NAME)?.[0] ?? dir, dir } });
  }
}

export const dropRepository = (): void => void Object.assign(start, { where: Where.Folder, repository: null, address: '', problem: '' });

const askOf = (first: FirstMessage | null): BringAsk | null => {
  const { repository, parent } = start;
  if (start.making === Making.Design) {
    const name = start.name.trim();

    return name ? { kind: BringKind.Design, parent, name } : null;
  }
  if (!repository) {
    return first && { kind: BringKind.Fresh, parent, first };
  }

  return 'url' in repository ? { kind: BringKind.Clone, url: repository.url, parent, first, taken: Taken.Refuse } : { kind: BringKind.Local, dir: repository.dir, first };
};

function reset(): void {
  typed.typed = '';
  dropRepository();
  Object.assign(start, { held: NOTHING_HELD, parent: '', making: Making.App, name: '' });
}

export async function begin(sent: FirstMessage | null, landed: () => boolean): Promise<void> {
  const first = sent && { ...sent, images: [...start.held.images, ...sent.images], files: [...start.held.files, ...sent.files] };
  const ask = askOf(first);
  if (!ask || start.running || !bridge) {
    return;
  }
  const control = new AbortController();
  typed.typed = first?.text ?? typed.typed;
  Object.assign(start, { running: control, problem: '', line: ask.kind === BringKind.Clone ? CLONING : STARTING, held: first ? { images: first.images, files: first.files } : start.held, turn: start.turn + 1 });
  const made = await hostPorts(bridge.product).bringer.bring(ask, (line) => PROGRESS.test(line) && !control.signal.aborted && (start.line = line), control.signal);
  if (!made.ok) {
    Object.assign(start, { running: null, problem: control.signal.aborted ? '' : made.reason });
    return;
  }
  const end = Date.now() + ARRIVAL_MS;
  while (!landed() && Date.now() < end) {
    await new Promise((done) => setTimeout(done, 50));
  }
  start.running = null;
  reset();
  start.turn += 1;
  closeStart();
}
