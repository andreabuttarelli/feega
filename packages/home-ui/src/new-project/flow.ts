import type { Template } from '../../../../cli/lib/scaffold/templates';
import { el, type View } from '../dom';
import { askView } from './ask-view';
import { buildView } from './build-view';
import { defaultsFor, followRequest, projectName } from './defaults';
import { Moment, Wait, chosenLook, reduce, start, type Action, type Column, type State } from './machine';
import { LooksStyle, looksView, type LooksView } from './looks-view';
import { rememberFramework, rememberedFramework } from './flag';
import { requestKindOf, resolveFramework } from './kinds';
import { AUTOMATIC, FREE_SLOTS, FailReason, Framework, ImportFailure, ImportProblem, SLOTS, Source, type FrameworkChoice, type Agents, type Builder, type DesignImporter, type DetectedAgent, type LookMaker, type MakerEvent, type Options } from './model';

export enum AskScreen {
  Form = 'form',
  Calm = 'calm'
}

export type FlowDeps = {
  askScreen: AskScreen;
  slowMs: number;
  documents: string;
  maker: LookMaker;
  importer: DesignImporter;
  agents: Agents;
  builder: Builder;
  pickFolder: () => Promise<string | null>;
  connect: (agent: DetectedAgent) => Promise<void>;
  useTemplate: (template: Template) => void;
  leave: () => void;
};

export type LooksApi = { more: () => void; pick: (slot: number) => void; choose: () => void; change: (slot: number, words: string) => void };

export type OptionsApi = { set: (change: Partial<Options>) => void; pickFolder: () => void };

export type Flow = { options: OptionsApi; view: () => View; state: () => State; watch: (listener: () => void) => void; looks: LooksApi; pick: (source: Source, link?: string) => void; start: (request: string) => void; stop: () => void };

const FLOW_KEY = 'new-project-flow';

const KNOWN = new Set<string>([AUTOMATIC, ...Object.values(Framework)]);

const remembered = (fallback: FrameworkChoice) => {
  const stored = rememberedFramework();

  return stored !== null && KNOWN.has(stored) ? (stored as FrameworkChoice) : fallback;
};

export function createFlow(deps: FlowDeps): Flow {
  const initial = defaultsFor('', deps.documents);
  let state = start({ ...initial, framework: remembered(initial.framework) });
  let agents: DetectedAgent[] | null = null;
  let looks: LooksView = { changing: null, opened: null };
  let link = '';
  let root: HTMLElement | null = null;
  const listeners: Array<() => void> = [];
  let run = 0;
  let controller = new AbortController();

  const fresh = () => {
    controller.abort();
    controller = new AbortController();

    return controller.signal;
  };

  const paint = () => {
    if (!root?.isConnected && root) {
      root = null;
    }
    root?.replaceChildren(screen());
    listeners.forEach((listener) => listener());
  };

  const apply = (action: Action) => {
    state = reduce(state, action);
    paint();
  };

  const timers = new Map<number, ReturnType<typeof setTimeout>>();

  const disarm = (slot: number) => {
    clearTimeout(timers.get(slot));
    timers.delete(slot);
  };

  const arm = (slot: number) => {
    if (timers.has(slot)) {
      return;
    }
    timers.set(slot, setTimeout(() => apply({ kind: 'slow', slot }), deps.slowMs));
  };

  const columnOf = (event: MakerEvent): Column => {
    if (event.kind === 'ready') {
      return { wait: Wait.Ready, look: event.look };
    }
    if (event.kind === 'failed') {
      return { wait: Wait.Failed, reason: event.reason };
    }

    return { wait: Wait.Working, role: event.agent.role, doing: event.agent.doing, step: event.agent.step, steps: event.agent.steps };
  };

  const onMaker = (token: number) => (event: MakerEvent) => {
    if (token !== run) {
      return;
    }
    if (event.kind === 'working') {
      arm(event.slot);
    } else {
      disarm(event.slot);
    }
    apply({ kind: 'column', slot: event.slot, column: columnOf(event) });
  };

  const makeLooks = async (slots: number[]) => {
    run += 1;
    await deps.maker.make({ text: state.request, kind: requestKindOf(state.request) }, state.round, slots, onMaker(run), fresh());
  };

  const readImport = async () => {
    run += 1;
    const token = run;
    apply({ kind: 'column', slot: 0, column: { wait: Wait.Working, role: 'Read', doing: `Reading your ${state.source === Source.Figma ? 'Figma' : 'Penpot'} file`, step: 1, steps: 2 } });
    try {
      const imported = await deps.importer.read(state.source as Source.Figma | Source.Penpot, link, state.request);
      if (token === run) {
        apply({ kind: 'imported', imported });
      }
    } catch (error) {
      if (token === run) {
        apply({ kind: 'problem', problem: error instanceof ImportFailure ? error.problem : ImportProblem.Unreadable });
      }
    }
  };

  const submit = () => {
    if (!state.request.trim()) {
      return;
    }
    looks = { changing: null, opened: null };
    apply({ kind: 'submit' });
    void (state.source === Source.NewLook ? makeLooks(SLOTS) : readImport());
  };

  const choose = async () => {
    const look = chosenLook(state);
    if (!look) {
      return;
    }
    const name = projectName(state.options, state.request, look.brand);
    state = reduce(state, { kind: 'option', change: { name } });
    apply({ kind: 'choose' });
    const { options } = state;
    const plan = { request: { text: state.request, kind: requestKindOf(state.request) }, look, framework: resolveFramework(state.request, options.framework), folder: options.folder, name: options.name, source: state.source };
    const signal = fresh();
    const result = await deps.builder.build(plan, (line) => apply({ kind: 'line', line }), signal);
    if (result.ok) {
      apply({ kind: 'finished' });

      return;
    }
    if (signal.aborted) {
      apply({ kind: 'revise' });

      return;
    }
    apply({ kind: 'failed', reason: result.reason });
  };

  const type = (request: string) => {
    const options = followRequest(state.options, state.request, request, deps.documents);
    state = reduce(reduce(state, { kind: 'type', request }), { kind: 'option', change: options });
  };

  const handlers = {
    type,
    fill: (request: string) => {
      type(request);
      paint();
    },
    submit,
    source: (source: Source) => apply({ kind: 'source', source }),
    link: (value: string) => void (link = value),
    toggleOptions: () => apply({ kind: 'options', open: !state.optionsOpen }),
    option: (change: Partial<State['options']>) => {
      if (change.framework) {
        rememberFramework(change.framework);
      }
      apply({ kind: 'option', change });
    },
    pickFolder: async () => {
      const folder = await deps.pickFolder();
      if (folder) {
        apply({ kind: 'option', change: { folder } });
      }
    },
    leave: deps.leave,
    connect: async (agent: DetectedAgent) => {
      await deps.connect(agent);
      agents = await deps.agents.installed();
      paint();
    },
    useTemplate: deps.useTemplate
  };

  const looksHandlers = {
    pick: (slot: number) => apply({ kind: 'pick', slot }),
    more: () => {
      apply({ kind: 'more' });
      looks = { changing: null, opened: null };
      void makeLooks(FREE_SLOTS);
    },
    choose: () => void choose(),
    back: () => {
      run += 1;
      fresh();
      SLOTS.forEach(disarm);
      apply({ kind: 'back' });
    },
    stop: () => {
      run += 1;
      fresh();
      SLOTS.forEach(disarm);
      for (const slot of SLOTS) {
        if (state.columns[slot]?.wait === Wait.Working) {
          apply({ kind: 'column', slot, column: { wait: Wait.Failed, reason: FailReason.Cancelled } });
        }
      }
    },
    retry: (slot: number) => {
      void deps.maker.make({ text: state.request, kind: requestKindOf(state.request) }, state.round, [slot], onMaker(run), controller.signal);
    },
    openChange: (slot: number | null) => {
      looks = { ...looks, changing: slot };
      paint();
    },
    open: (slot: number | null) => {
      looks = { ...looks, opened: slot };
      paint();
    },
    use: (slot: number) => {
      looks = { changing: null, opened: null };
      apply({ kind: 'pick', slot });
      void choose();
    },
    change: (slot: number, words: string) => {
      const column = state.columns[slot];
      if (column?.wait !== Wait.Ready) {
        return;
      }
      looks = { ...looks, changing: null };
      void deps.maker.change(column.look, words, slot, onMaker(run), controller.signal);
    }
  };

  const buildHandlers = {
    retry: () => void choose(),
    looks: () => apply({ kind: 'revise' }),
    rename: () => {
      apply({ kind: 'back' });
      apply({ kind: 'options', open: true });
    }
  };

  const askForm = () => askView(state, agents, { ...handlers, option: handlers.option, pickFolder: () => void handlers.pickFolder(), connect: (agent) => void handlers.connect(agent) });

  const SCREENS: Record<Moment, () => HTMLElement> = {
    [Moment.Ask]: () => (deps.askScreen === AskScreen.Calm ? el('div', { class: 'np-calm' }) : askForm()),
    [Moment.Looks]: () => looksView(state, looks, deps.askScreen === AskScreen.Calm ? { ...looksHandlers, open: (slot) => slot !== null && looksHandlers.pick(slot) } : looksHandlers, deps.askScreen === AskScreen.Calm ? LooksStyle.Chat : LooksStyle.Classic),
    [Moment.Building]: () => buildView(state, buildHandlers)
  };

  const screen = () => SCREENS[state.moment]();

  return {
    state: () => state,
    watch: (listener) => void listeners.push(listener),
    looks: looksHandlers,
    options: { set: handlers.option, pickFolder: () => void handlers.pickFolder() },
    pick: (source, link = '') => {
      handlers.source(source);
      link && handlers.link(link);
    },
    start: (request) => {
      handlers.type(request);
      handlers.submit();
    },
    stop: () => {
      run += 1;
      controller.abort();
      SLOTS.forEach(disarm);
    },
    view: () => ({
      key: FLOW_KEY,
      build: () => {
        root = el('div', { class: 'np-root' }, screen());
        void deps.agents.installed().then((found) => {
          agents = found;
          paint();
        });

        return root;
      },
      patch: () => undefined
    })
  };
}
