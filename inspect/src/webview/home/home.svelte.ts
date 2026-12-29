import { tick } from 'svelte';
import { AiState } from '../../messages';
import { ItemKind } from '../../host/ai/transcript';
import type { ChatState } from '../ai-state.svelte';
import { desktopShell } from '../host';
import { AccountState, ToHost } from '../../messages';
import { DeskAct } from '../project-menu';
import { BringKind } from './bring';
import { openBring } from './bring.svelte';
import { ACTIONS, candidatesOf } from './home-actions';
import { agentBrief, parseAgentReply } from './agent-reply';
import type { Arrival, DesignSource, HomeAgent, HomeView, Landing, Line, OpenAnswer } from './home-bridge';
import { matchIntent, type Step } from './intent';
import { openStart } from './new-project.svelte';
import { product, productTalk, type ProductTalk } from './product/product.svelte';

export enum Place {
  Home = 'home',
  Coming = 'coming',
  Project = 'project'
}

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
const FRAMES = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

const bridge = desktopShell?.home;
const landing: Landing | null = bridge?.landing() ?? null;

const placeOf = ({ coming, arrival }: Landing): Place => (arrival ? Place.Project : coming ? Place.Coming : Place.Home);

export const home = $state<{ place: Place; view: HomeView | null; asking: Asking; steps: Step[]; held: string[]; arrival: Arrival | null; talked: boolean; hello: boolean; problem: string }>({
  place: landing ? placeOf(landing) : Place.Project,
  view: null,
  asking: Asking.Nothing,
  steps: [],
  held: [],
  arrival: landing?.arrival ?? null,
  talked: false,
  hello: false,
  problem: ''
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

export const HELLO = [
  'Hi, I\'m Feego. In Feega you change your running app by hand or by asking me, and the code changes with it.',
  'To start, open a folder, make a new project, or bring in a design from Figma or Penpot.'
];

export function homeTalk(store: ChatState, arrived: (arrival: Arrival) => void) {
  let waiting: string | null = null;

  const say = (text: string) => {
    store.items = [...store.items, { kind: ItemKind.Agent, text }];
  };

  const lines = (): Line[] => {
    const said = store.items.flatMap((item): Line[] => (item.kind === ItemKind.User ? [{ from: 'you', text: item.text }] : item.kind === ItemKind.Agent ? [{ from: 'feego', text: item.text }] : []));

    return said.some((line) => line.from === 'you') ? said : [];
  };

  let making: ProductTalk | null = null;

  const maker = (): ProductTalk | null => (making ??= bridge ? productTalk({ bridge: bridge.product, documents: () => home.view?.documents ?? '', say, signIn: bridge.signIn, told: () => bridge.threadNow(lines()) }) : null);

  const answered = (answer: OpenAnswer | null) => {
    home.problem = answer && !answer.ok ? answer.reason : '';
  };

  const ports = {
    open: (dir: string, follow = '') => void bridge?.open(dir, lines(), follow).then(answered),
    pickFolder: () => void bridge?.pickFolder(lines()).then(answered),
    switchTo: (key: string, follow: string) => bridge?.switchTo(key, follow),
    newProduct: openStart,
    importDesign: (source: DesignSource, link: string) => maker()?.bring(source, link),
    clone: (url: string) => openBring(BringKind.Clone, url),
    template: () => openBring(BringKind.Template),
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
    const outcome = await bridge.ask(text, agentBrief(candidates));
    if (home.place === Place.Home) {
      store.state = AiState.Idle;
    }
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
    if (reply?.kind === 'do' && home.place === Place.Home) {
      run(reply.step);
      return;
    }
    say(reply?.kind === 'say' ? reply.text : UNANSWERED);
  };

  const offerAgents = (text: string | null) => {
    waiting = text;
    home.asking = Asking.Agent;
    say(home.view?.agents.length === 0 ? 'no coding agent found on this computer. who should I think with?' : 'who should I think with?');
  };

  const converse = (text: string) => {
    store.items = [...store.items, { kind: ItemKind.User, text, context: null }];
    home.talked = true;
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
    text !== null && agent.id !== CREDITS.id && void ask(text, Retry.Allowed);
  };

  const land = async (arrival: Arrival) => {
    home.arrival = arrival;
    home.asking = Asking.Nothing;
    arrived(arrival);
    maker()?.leave();
    home.problem = '';
    home.place = Place.Project;
    await tick();
    await FRAMES();
    bridge?.arrived();
  };

  const greet = () => {
    const view = home.view;
    if (home.hello || home.place !== Place.Home || !view?.newcomer || view.recents.length > 0) {
      return;
    }
    home.hello = true;
    bridge?.greeted?.();
  };

  const listen = () => {
    if (!bridge) {
      return;
    }
    bridge.onState((view) => (home.view = view));
    bridge.onProduct(() => home.place === Place.Home && openStart());
    bridge.onArrival((arrival) => void land(arrival));
    if (home.place === Place.Home) {
      void bridge.state().then((view) => (home.view ??= view));
    }
    home.place === Place.Project && void FRAMES().then(() => bridge.arrived());
  };

  return { listen, greet, maker, converse, choose, run, offerAgents, ports, install: () => ((home.asking = Asking.Install), say('install one in a terminal and I will find it by myself. these work with me:')) };
}

export type HomeTalk = ReturnType<typeof homeTalk>;
