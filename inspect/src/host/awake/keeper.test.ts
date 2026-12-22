import { describe, expect, it } from 'vitest';
import { Hold, type Battery } from './hold-policy';
import { awakeKeeper, type KeeperPorts } from './keeper';
import { WAITING_GRACE_MS } from './turn-counter';

const PLUGGED: Battery = { onBattery: false, percent: 100 };
const flush = () => new Promise((resolve) => setImmediate(resolve));

const rig = (over: Partial<KeeperPorts> = {}) => {
  const state = { clock: 0, battery: PLUGGED, keepAwake: true, reachable: false, paired: false, held: [] as Hold[], released: 0, ticks: [] as (() => void)[], stopped: 0, changes: [] as (Hold | null)[] };
  const keeper = awakeKeeper({
    holder: { hold: (why) => (state.held.push(why), () => void state.released++) },
    battery: async () => state.battery,
    now: () => state.clock,
    settings: () => ({ keepAwake: state.keepAwake, reachable: state.reachable }),
    phonePaired: () => state.paired,
    every: (_ms, run) => (state.ticks.push(run), () => void state.stopped++),
    changed: (hold) => state.changes.push(hold),
    ...over
  });

  return { state, keeper, tick: async () => (state.ticks.at(-1)?.(), flush()) };
};

const working = (id = 'a', waiting = false) => ({ id, running: true, waiting });
const idle = (id = 'a') => ({ id, running: false, waiting: false });

describe('awakeKeeper', () => {
  it('holds while a turn runs and lets go when it ends', async () => {
    const { state, keeper } = rig();
    keeper.turns([working()]);
    await flush();

    expect(state.held).toEqual([Hold.Turn]);
    expect(keeper.holding()).toBe(Hold.Turn);

    keeper.turns([idle()]);

    expect(state.released).toBe(1);
    expect(keeper.holding()).toBeNull();
  });

  it('holds once for many turns', async () => {
    const { state, keeper } = rig();
    keeper.turns([working('a'), working('b')]);
    await flush();
    keeper.turns([working('a'), working('b'), working('c')]);

    expect(state.held).toEqual([Hold.Turn]);
  });

  it('holds nothing when nothing runs', async () => {
    const { state, keeper } = rig();
    keeper.turns([idle()]);
    await flush();

    expect(state.held).toEqual([]);
    expect(state.ticks).toEqual([]);
  });

  it('holds nothing when the switch is off', async () => {
    const { state, keeper } = rig();
    state.keepAwake = false;
    keeper.turns([working()]);
    await flush();

    expect(state.held).toEqual([]);
  });

  it('lets go of a chat that waits more than ten minutes for the person', async () => {
    const { state, keeper, tick } = rig();
    keeper.turns([working('a', true)]);
    await flush();
    expect(keeper.holding()).toBe(Hold.Turn);

    state.clock = WAITING_GRACE_MS;
    await tick();

    expect(keeper.holding()).toBeNull();
    expect(state.released).toBe(1);
  });

  it('holds again when the person answers', async () => {
    const { state, keeper, tick } = rig();
    keeper.turns([working('a', true)]);
    await flush();
    state.clock = WAITING_GRACE_MS;
    await tick();
    keeper.turns([working('a')]);
    await flush();

    expect(keeper.holding()).toBe(Hold.Turn);
  });

  it('holds nothing on battery under twenty percent', async () => {
    const { state, keeper } = rig();
    state.battery = { onBattery: true, percent: 19 };
    keeper.turns([working()]);
    await flush();

    expect(state.held).toEqual([]);
  });

  it('lets go when the battery drops under twenty percent', async () => {
    const { state, keeper, tick } = rig();
    keeper.turns([working()]);
    await flush();
    state.battery = { onBattery: true, percent: 15 };
    await tick();

    expect(keeper.holding()).toBeNull();
  });

  it('keeps a paired phone reachable while plugged in', async () => {
    const { state, keeper } = rig();
    state.reachable = true;
    state.paired = true;
    keeper.poke();
    await flush();

    expect(state.held).toEqual([Hold.Reachable]);
  });

  it('does not keep a phone reachable on battery or without a phone', async () => {
    const onBattery = rig();
    onBattery.state.reachable = true;
    onBattery.state.paired = true;
    onBattery.state.battery = { onBattery: true, percent: 90 };
    onBattery.keeper.poke();
    await flush();

    const unpaired = rig();
    unpaired.state.reachable = true;
    unpaired.keeper.poke();
    await flush();

    expect(onBattery.state.held).toEqual([]);
    expect(unpaired.state.held).toEqual([]);
  });

  it('swaps the reason without holding twice', async () => {
    const { state, keeper } = rig();
    state.reachable = true;
    state.paired = true;
    keeper.poke();
    await flush();
    keeper.turns([working()]);

    expect(state.held).toEqual([Hold.Reachable, Hold.Turn]);
    expect(state.released).toBe(1);
  });

  it('release lets go of everything and ignores later turns', async () => {
    const { state, keeper } = rig();
    keeper.turns([working()]);
    await flush();
    keeper.release();
    keeper.turns([working('b')]);
    await flush();

    expect(state.released).toBe(1);
    expect(state.stopped).toBe(1);
    expect(state.held).toEqual([Hold.Turn]);
    expect(keeper.holding()).toBeNull();
  });

  it('stops polling when nothing is wanted', async () => {
    const { state, keeper } = rig();
    keeper.turns([working()]);
    await flush();
    keeper.turns([idle()]);

    expect(state.stopped).toBe(1);
  });

  it('tells who listens when the hold changes', async () => {
    const { state, keeper } = rig();
    keeper.turns([working()]);
    await flush();
    keeper.turns([idle()]);

    expect(state.changes).toEqual([Hold.Turn, null]);
  });
});
