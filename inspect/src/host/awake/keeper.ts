import { Hold, holdFor, type Battery, type Demand } from './hold-policy';
import { turnCounter, type Turning } from './turn-counter';

export const POLL_MS = 60 * 1000;

const MAINS: Battery = { onBattery: false, percent: null };

export type Holder = { hold: (why: Hold) => () => void };

export type KeeperSettings = { keepAwake: boolean; reachable: boolean };

export type KeeperPorts = {
  holder: Holder;
  battery: () => Promise<Battery>;
  now: () => number;
  settings: () => KeeperSettings;
  phonePaired: () => boolean;
  every: (ms: number, run: () => void) => () => void;
  changed?: (hold: Hold | null) => void;
};

export type Keeper = { turns: (chats: Turning[]) => void; poke: () => void; release: () => void; holding: () => Hold | null };

export const awakeKeeper = (ports: KeeperPorts): Keeper => {
  const count = turnCounter(ports.now);
  let chats: Turning[] = [];
  let battery: Battery = MAINS;
  let held: { hold: Hold; release: () => void } | null = null;
  let stopTicking: (() => void) | null = null;
  let closed = false;

  const demand = (): Demand => {
    const { keepAwake, reachable } = ports.settings();

    return { turns: count(chats), keepAwake, reachable, phonePaired: reachable && ports.phonePaired() };
  };

  const wanted = (asked: Demand): boolean => (asked.keepAwake && asked.turns > 0) || (asked.reachable && asked.phonePaired);

  const settle = (asked: Demand) => {
    const next = holdFor(asked, battery);
    if (next === (held?.hold ?? null)) {
      return;
    }

    held?.release();
    held = next ? { hold: next, release: ports.holder.hold(next) } : null;
    ports.changed?.(next);
  };

  const stopPolling = () => {
    stopTicking?.();
    stopTicking = null;
  };

  const refresh = async () => {
    battery = await ports.battery().catch(() => battery);
    if (closed) {
      return;
    }

    const asked = demand();
    settle(asked);
    wanted(asked) || stopPolling();
  };

  const poke = () => {
    if (closed) {
      return;
    }

    const asked = demand();
    if (!wanted(asked)) {
      stopPolling();
      settle(asked);
      return;
    }

    if (stopTicking) {
      settle(asked);
      return;
    }

    stopTicking = ports.every(POLL_MS, () => void refresh());
    void refresh();
  };

  return {
    turns: (next) => {
      chats = next;
      poke();
    },
    poke,
    release: () => {
      closed = true;
      stopPolling();
      held?.release();
      held = null;
    },
    holding: () => held?.hold ?? null
  };
};
