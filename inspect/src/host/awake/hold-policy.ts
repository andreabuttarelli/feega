export enum Hold {
  Turn = 'turn',
  Reachable = 'reachable'
}

export const LOW_BATTERY_PERCENT = 20;

export type Battery = { onBattery: boolean; percent: number | null };

export type Demand = { turns: number; keepAwake: boolean; reachable: boolean; phonePaired: boolean };

export const holdFor = (demand: Demand, battery: Battery): Hold | null => {
  if (battery.onBattery && battery.percent !== null && battery.percent < LOW_BATTERY_PERCENT) {
    return null;
  }

  if (demand.keepAwake && demand.turns > 0) {
    return Hold.Turn;
  }

  if (demand.reachable && demand.phonePaired && !battery.onBattery) {
    return Hold.Reachable;
  }

  return null;
};
