import { designImporter } from '../../../../../packages/home-ui/src/new-project/design-importer';
import { AskScreen, createFlow, type Flow } from '../../../../../packages/home-ui/src/new-project/flow';
import { slowMs } from '../../../../../packages/home-ui/src/new-project/flag';
import type { State } from '../../../../../packages/home-ui/src/new-project/machine';
import type { ImportProblem, Source } from '../../../../../packages/home-ui/src/new-project/model';
import type { DesignSource, ProductBridge } from '../home-bridge';
import { problemSay, sayOf } from './idea';
import { hostPorts } from './new-project-ports';
import { Order, saidOf } from './product-say';

const HELD_REPLY = 'noted. it will be my next message to the project once it is open.';
const OPTIONS_LINE = 'options. you can also say it in words, like "make it in Next".';

export const product = $state<{ flow: Flow | null; state: State | null; options: boolean; connect: string | null }>({ flow: null, state: null, options: false, connect: null });

export type ProductPorts = { bridge: ProductBridge; documents: () => string; say: (text: string) => void; signIn: () => void; told: () => void };

export function productTalk({ bridge, documents, say, signIn, told }: ProductPorts) {
  let ports: ReturnType<typeof hostPorts> | null = null;
  let current: Flow | null = null;
  let line = '';
  let problem: ImportProblem | null = null;

  const leave = () => {
    current?.stop();
    current = null;
    product.flow = null;
    product.state = null;
    product.options = false;
    product.connect = null;
    line = '';
    problem = null;
  };

  const explain = (found: ImportProblem) => {
    const { text, button } = problemSay(found);
    product.connect = button;
    say(text);
  };

  const heard = (flow: Flow) => {
    if (current !== flow) {
      return;
    }
    const state = flow.state();
    product.state = { ...state };
    if (state.problem !== problem) {
      problem = state.problem;
      product.connect = null;
      problem && explain(problem);
    }
    const next = sayOf(state);
    if (next === line || state.problem) {
      return;
    }
    line = next;
    say(next);
    told();
  };

  const flowNow = (): Flow => {
    if (current) {
      return current;
    }
    ports ??= hostPorts(bridge);
    const flow = createFlow({ askScreen: AskScreen.Calm, documents: documents(), slowMs: slowMs(), importer: designImporter((file) => bridge.designRead(file)), ...ports, pickFolder: bridge.pickParent, connect: async () => undefined, useTemplate: () => undefined, leave });
    current = flow;
    product.flow = flow;
    flow.watch(() => heard(flow));

    return flow;
  };

  const open = (idea: string) => {
    const flow = flowNow();
    if (idea) {
      flow.start(idea);
      return;
    }
    heard(flow);
  };

  const bring = (source: DesignSource, link: string) => {
    const flow = flowNow();
    flow.pick(source as Source, link);
    link && flow.start(`${source} design`);
    link || heard(flow);
  };

  const send = (text: string) => {
    const flow = flowNow();
    const said = saidOf(flow.state(), text);
    const acts: Record<Order, () => void> = {
      [Order.Hold]: () => (bridge.holdNewAsk(text), say(HELD_REPLY)),
      [Order.More]: () => flow.looks.more(),
      [Order.Pick]: () => said.order === Order.Pick && flow.looks.pick(said.slot),
      [Order.Choose]: () => flow.looks.choose(),
      [Order.Change]: () => said.order === Order.Change && flow.looks.change(said.slot, said.words),
      [Order.Request]: () => said.order === Order.Request && ((product.options = false), flow.start(said.text)),
      [Order.Design]: () => said.order === Order.Design && ((product.options = false), flow.pick(said.source, said.link), flow.start(said.text || `${said.source} design`)),
      [Order.Source]: () => said.order === Order.Source && flow.pick(said.source),
      [Order.NeedLink]: () => say(sayOf(flow.state())),
      [Order.Options]: showOptions
    };
    acts[said.order]();
    told();
  };

  const showOptions = () => {
    if (product.options) {
      product.options = false;
      return;
    }
    product.options = true;
    say(OPTIONS_LINE);
  };

  const connect = async () => {
    const answer = await bridge.designConnect();
    answer.kind === 'signed-out' && signIn();
  };

  return { open, bring, send, leave, cancel: () => current?.stop(), showOptions, connect: () => void connect() };
}

export type ProductTalk = ReturnType<typeof productTalk>;
