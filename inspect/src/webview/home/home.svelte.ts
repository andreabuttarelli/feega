import { tick } from 'svelte';
import { AiState } from '../../messages';
import { ItemKind } from '../../host/ai/transcript';
import type { ChatState } from '../ai-state.svelte';
import { desktopShell } from '../host';
import { AccountState, ToHost } from '../../messages';
import { DeskAct } from '../project-menu';
import type { AcpId } from '../../host/ai/acp-agents';
import { BringKind } from './bring';
import { openBring } from './bring.svelte';
import { ACTIONS, candidatesOf } from './home-actions';
import { agentBrief, parseAgentReply } from './agent-reply';
import type { Arrival, DesignSource, HomeAgent, HomeView, Landing, Line, OpenAnswer } from './home-bridge';
import { matchIntent, type Step } from './intent';
import type { HeldFiles } from './home-chat';
import { Place } from './place';
import { hostPorts } from './product/new-project-ports';
import { product, productTalk, type ProductTalk } from './product/product.svelte';

export enum Asking {
  Nothing = 'nothing',
  Which = 'which',
  Agent = 'agent',
  Install = 'install'
}

enum Retry {
  Allowed = 'allowed',
  Spent = 'spent'
}

export const CREDITS: HomeAgent = { id: 'feega', label: 'Feega credits' };

const UNANSWERED = 'I could not answer that right now. say "open" and a project name, tell me an idea, or paste a link.';
const SETTING_UP = 'setting up the project.';
const GLOW_MS = 1600;
const ARRIVAL_MS = 3000;
const ARRIVAL_POLL_MS = 50;
const NOTHING_HELD: HeldFiles = { images: [], files: [] };
const FRAMES = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

const bridge = desktopShell?.home;
const landing: Landing | null = bridge?.landing() ?? null;

const placeOf = ({ coming, arrival }: Landing): Place => (arrival ? Place.Project : coming ? Place.Coming : Place.Home);

export const home = $state<{ place: Place; view: HomeView | null; asking: Asking; steps: Step[]; held: string[]; arrival: Arrival | null; talked: boolean; problem: string; fresh: boolean; glows: boolean }>({
  place: landing ? placeOf(landing) : Place.Project,
  view: null,
  asking: Asking.Nothing,
  steps: [],
  held: [],
  arrival: landing?.arrival ?? null,
  talked: false,
  problem: '',
  fresh: false,
  glows: false
});

export const landed: Arrival | null = landing?.arrival ?? null;

export const hasHome = bridge !== undefined;

const HOME_ACCOUNT: Record<ToHost.SignIn | ToHost.CancelSignIn | ToHost.SignOut, () => void> = {
  [ToHost.SignIn]: () => bridge?.signIn(),
  [ToHost.CancelSignIn]: () => desktopShell?.desk?.act(DeskAct.CancelSignIn),
  [ToHost.SignOut]: () => desktopShell?.desk?.act(DeskAct.SignOut)
};

export const homeAccountAct = (kind: keyof typeof HOME_ACCOUNT) => HOME_ACCOUNT[kind]();

const accountStateOf = ({ signingIn, email }: HomeView) => (signingIn ? AccountState.Waiting : email ? AccountState.SignedIn : AccountState.SignedOut);

export const homeAccount = (view: HomeView) => ({ state: accountStateOf(view), email: view.email ?? undefined });

export function homeTalk(store: ChatState, arrived: (arrival: Arrival) => void, refill: (text: string) => void) {
  let waiting: string | null = null;
  let held = NOTHING_HELD;
  let creating = false;
  let dimming: ReturnType<typeof setTimeout> | undefined;

  const freshen = () => {
    if (home.place !== Place.Home || creating) {
      return;
    }
    maker()?.leave();
    clearTimeout(dimming);
    waiting = null;
    store.items = [];
    store.images = true;
    Object.assign(home, { fresh: true, glows: true, talked: false, asking: Asking.Nothing, problem: '' });
    dimming = setTimeout(() => (home.glows = false), GLOW_MS);
  };

  const unfreshen = () => {
    if (home.fresh && !creating && store.items.length === 0) {
      clearTimeout(dimming);
      store.images = false;
      Object.assign(home, { fresh: false, glows: false });
    }
  };

  const settle = () => {
    store.state = AiState.Idle;
    store.items = [];
    Object.assign(home, { fresh: false, talked: false });
  };

  const create = async (text: string, agent: string): Promise<void> => {
    if (!bridge || creating) {
      return;
    }
    creating = true;
    store.state = AiState.Busy;
    say(SETTING_UP);
    const made = await hostPorts(bridge.product).bringer.bring({ kind: BringKind.Fresh, parent: '', first: { agent: agent as AcpId, text, ...held } }, () => undefined, new AbortController().signal);
    const end = Date.now() + ARRIVAL_MS;
    while (made.ok && home.place === Place.Home && Date.now() < end) {
      await new Promise((done) => setTimeout(done, ARRIVAL_POLL_MS));
    }
    creating = false;
    if (made.ok) {
      held = NOTHING_HELD;
      home.place === Place.Home && settle();
      return;
    }
    store.state = AiState.Idle;
    store.items = [];
    say(made.reason);
    refill(text);
  };

  const say = (text: string) => {
    store.items = [...store.items, { kind: ItemKind.Agent, text }];
  };

  const lines = (): Line[] => {
    const asked = store.items.findLastIndex((item) => item.kind === ItemKind.User);
    const told = thinking === null ? store.items : store.items.filter((_item, at) => at !== asked);
    const said = told.flatMap((item): Line[] => (item.kind === ItemKind.User ? [{ from: 'you', text: item.text }] : item.kind === ItemKind.Agent ? [{ from: 'feego', text: item.text }] : []));

    return said.some((line) => line.from === 'you') ? said : [];
  };

  let thinking: string | null = null;

  let making: ProductTalk | null = null;

  const maker = (): ProductTalk | null => (making ??= bridge ? productTalk({ bridge: bridge.product, documents: () => home.view?.documents ?? '', say, signIn: bridge.signIn, told: () => bridge.threadNow(lines()) }) : null);

  const answered = (answer: OpenAnswer | null) => {
    home.problem = answer && !answer.ok ? answer.reason : '';
  };

  const ports = {
    open: (dir: string, follow = '') => void bridge?.open(dir, lines(), follow).then(answered),
    openComputer: (id: string, project?: string) => {
      const answer = bridge?.openComputer?.(id, project);
      if (answer) {
        void answer.then(answered);
      }
    },
    pickFolder: () => void bridge?.pickFolder(lines()).then(answered),
    switchTo: (key: string, follow: string) => bridge?.switchTo(key, follow),
    newProduct: freshen,
    importDesign: (source: DesignSource, link: string) => maker()?.bring(source, link),
    clone: (url: string) => openBring(url),
    settings: () => bridge?.settings(),
    signIn: () => bridge?.signIn(),
    checkUpdates: () => bridge?.checkUpdates(),
    cloud: () => bridge?.cloud(),
    forget: (dir: string) => bridge?.forget(dir)
  };

  const run = (step: Step) => {
    home.asking = Asking.Nothing;
    say(ACTIONS[step.action].line(step));
    ACTIONS[step.action].run(ports, step);
  };

  const ask = async (text: string, retry: Retry): Promise<void> => {
    if (!bridge || !home.view) {
      say(UNANSWERED);
      return;
    }
    const candidates = candidatesOf(home.view);
    store.state = AiState.Busy;
    thinking = text;
    const outcome = await bridge.ask(text, agentBrief(candidates));
    thinking = null;
    if (home.place !== Place.Home) {
      return;
    }
    store.state = AiState.Idle;
    if (outcome.kind === 'signed-out' && retry === Retry.Allowed) {
      say(`${outcome.label} is installed but not signed in. opening its sign in.`);
      if (await bridge.signInAgent()) {
        say('signed in.');
        return ask(text, Retry.Spent);
      }
      say(`${outcome.label} did not sign in. sign in to it in a terminal, then write to me again.`);
      return;
    }
    const reply = outcome.kind === 'reply' ? parseAgentReply(outcome.text, candidates) : null;
    if (reply?.kind === 'do') {
      run(reply.step);
      return;
    }
    say(reply?.kind === 'say' ? reply.text : UNANSWERED);
  };

  const offerAgents = (text: string | null) => {
    if (waiting !== null && text !== null) {
      waiting = `${waiting}\n${text}`;
      return;
    }
    waiting = text;
    home.asking = Asking.Agent;
    say(home.view?.agents.length === 0 ? 'no coding agent found on this computer. who should I think with?' : 'who should I think with?');
  };

  const deliver = (text: string, agent: string) => (home.fresh ? create(text, agent) : ask(text, Retry.Allowed));

  const converse = (text: string, sent: HeldFiles) => {
    if (creating) {
      return;
    }
    store.items = [...store.items, { kind: ItemKind.User, text, context: null }];
    home.talked = true;
    if (home.fresh) {
      held = { images: [...held.images, ...sent.images], files: [...held.files, ...sent.files] };
      home.view?.agent ? void create(text, home.view.agent) : offerAgents(text);
      return;
    }
    if (product.flow) {
      maker()?.send(text);
      return;
    }
    const view = home.view;
    if (!view) {
      say(UNANSWERED);
      return;
    }
    const outcome = matchIntent(text, candidatesOf(view));
    if (outcome.kind === 'do') {
      run(outcome.step);
      return;
    }
    if (outcome.kind === 'pick') {
      home.steps = outcome.steps;
      home.asking = Asking.Which;
      say('which one?');
      return;
    }
    if (view.agent === null || (view.agent === CREDITS.id && view.agents.length === 0)) {
      offerAgents(text);
      return;
    }
    void ask(text, Retry.Allowed);
  };

  const choose = (agent: HomeAgent) => {
    home.asking = Asking.Nothing;
    if (agent.id === CREDITS.id && !home.view?.email) {
      say('sign in to Feega first, then choose the credits again.');
      bridge?.signIn();
      return;
    }
    bridge?.chooseAgent(agent.id);
    say(`${agent.label}. I will use it from now on.`);
    const text = waiting;
    waiting = null;
    text !== null && (home.fresh || agent.id !== CREDITS.id) && void deliver(text, agent.id);
  };

  const land = async (arrival: Arrival) => {
    home.fresh && settle();
    Object.assign(home, { arrival, fresh: false, glows: false });
    home.asking = Asking.Nothing;
    home.held = thinking === null ? home.held : [...home.held, thinking];
    arrived(arrival);
    maker()?.leave();
    home.problem = '';
    home.place = Place.Project;
    await tick();
    await FRAMES();
    bridge?.arrived();
  };

  const listen = () => {
    if (!bridge) {
      return;
    }
    bridge.onState((view) => (home.view = view));
    bridge.onProduct(() => freshen());
    bridge.onArrival((arrival) => void land(arrival));
    if (home.place === Place.Home) {
      void bridge.state().then((view) => (home.view ??= view));
    }
    home.place === Place.Project && void FRAMES().then(() => bridge.arrived());
  };

  return { listen, maker, converse, freshen, unfreshen, choose, run, offerAgents, ports, install: () => ((home.asking = Asking.Install), say('install one in a terminal and I will find it by myself. these work with me:')) };
}

export type HomeTalk = ReturnType<typeof homeTalk>;
