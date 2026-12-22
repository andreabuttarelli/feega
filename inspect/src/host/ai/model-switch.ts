import { ConfigCategory, type ConfigView } from './agent-session';
import { newerModel } from './model-family';
import { NO_UPGRADE, Phase, Signal, advance, nearestEffort, safeToSwitch, targetOf, type Moment, type Upgrade } from './model-upgrade';

export type SwitchChat = { id: string; agent: string };

export type SwitchDeps = {
  chats: () => SwitchChat[];
  configs: (chat: string) => ConfigView[];
  moment: (chat: string) => Moment;
  change: (chat: string, config: string, value: string) => Promise<string | null>;
  announce: (chat: string, upgrade: Upgrade) => void;
  said: (chat: string, text: string) => void;
};

type Effort = { config: string; value: string; order: string[] };

type Kept = Effort & { model: string };

const NOW_ON = (name: string) => `Now on ${name}`;

const IDLE_MOMENT = { draining: false } as const;

const configOf = (configs: ConfigView[], category: ConfigCategory): ConfigView | undefined => configs.find((config) => config.category === category);

export const modelSwitch = (deps: SwitchDeps) => {
  const states = new Map<string, Upgrade>();
  const inflight = new Map<string, Promise<void>>();
  const efforts = new Map<string, Kept>();

  const stateOf = (chat: string): Upgrade => states.get(chat) ?? NO_UPGRADE;

  const move = (chat: string, event: Parameters<typeof advance>[1]): Upgrade => {
    const before = stateOf(chat);
    const after = advance(before, event);
    states.set(chat, after);
    if (after.phase !== before.phase || after.to?.id !== before.to?.id || after.reason !== before.reason) {
      deps.announce(chat, after);
    }

    return after;
  };

  const effortOf = (chat: string): Effort | null => {
    const effort = configOf(deps.configs(chat), ConfigCategory.Effort);

    return effort ? { config: effort.id, value: effort.current, order: effort.values.map((value) => value.id) } : null;
  };

  const fitEffort = async (chat: string): Promise<void> => {
    const kept = efforts.get(chat);
    const configs = deps.configs(chat);
    const effort = configOf(configs, ConfigCategory.Effort);
    if (!kept || !effort || configOf(configs, ConfigCategory.Model)?.current !== kept.model) {
      return;
    }
    const wanted = nearestEffort(kept.order, kept.value, effort.values.map((value) => value.id));
    if (wanted === null || wanted === effort.current) {
      efforts.delete(chat);

      return;
    }
    efforts.delete(chat);
    await deps.change(chat, effort.id, wanted);
  };

  const offerFor = (chat: SwitchChat) => {
    const model = configOf(deps.configs(chat.id), ConfigCategory.Model);

    return model ? targetOf(newerModel(chat.agent, model.values, model.current)) : null;
  };

  const run = async (chat: string): Promise<void> => {
    const to = stateOf(chat).to;
    const model = configOf(deps.configs(chat), ConfigCategory.Model);
    if (!to || !model) {
      return;
    }
    const effort = effortOf(chat);
    effort && efforts.set(chat, { ...effort, model: to.id });
    const failure = await deps.change(chat, model.id, to.id);
    if (failure !== null) {
      efforts.delete(chat);
      move(chat, { signal: Signal.Failed, reason: failure });

      return;
    }
    move(chat, { signal: Signal.Succeeded });
    deps.said(chat, NOW_ON(to.name));
    await fitEffort(chat);
  };

  const attempt = (chat: string, ignoring: Partial<Moment> = {}): Promise<void> => {
    const running = inflight.get(chat);
    if (running) {
      return running;
    }
    if (stateOf(chat).phase !== Phase.Waiting || !safeToSwitch({ ...deps.moment(chat), ...ignoring })) {
      return Promise.resolve();
    }
    move(chat, { signal: Signal.Safe });
    const job = run(chat).finally(() => inflight.delete(chat));
    inflight.set(chat, job);

    return job;
  };

  const seen = (chat: SwitchChat) => {
    move(chat.id, { signal: Signal.Offer, to: offerFor(chat) });
    void fitEffort(chat.id);
  };

  const click = (chat: string): string[] => {
    const agent = deps.chats().find((one) => one.id === chat)?.agent;
    const same = deps.chats().filter((one) => one.agent === agent && [Phase.Offered, Phase.Failed].includes(stateOf(one.id).phase));
    same.forEach((one) => move(one.id, { signal: Signal.Click }));

    return same.map((one) => one.id);
  };

  return {
    view: stateOf,
    seen,
    click,
    idle: (chat: string) => attempt(chat),
    between: (chat: string) => attempt(chat, IDLE_MOMENT),
    waiting: (chat: string) => stateOf(chat).phase === Phase.Waiting,
    forget: (chat: string) => {
      states.delete(chat);
      efforts.delete(chat);
    }
  };
};

export type ModelSwitch = ReturnType<typeof modelSwitch>;
