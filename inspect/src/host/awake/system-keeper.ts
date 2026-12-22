import { readBattery, realBatteryPorts } from './battery';
import type { Hold } from './hold-policy';
import { awakeKeeper, type Holder, type Keeper, type KeeperSettings } from './keeper';
import { processHolder, realSpawn } from './process-holder';

export type SystemKeeperPorts = { holder?: Holder; settings: () => KeeperSettings; phonePaired: () => boolean; changed?: (hold: Hold | null) => void; failed?: (why: string) => void };

export const systemKeeper = ({ holder, settings, phonePaired, changed, failed }: SystemKeeperPorts): Keeper =>
  awakeKeeper({
    holder: holder ?? processHolder({ platform: process.platform, pid: process.pid, spawn: realSpawn, failed }),
    battery: () => readBattery(process.platform, realBatteryPorts),
    now: Date.now,
    settings,
    phonePaired,
    every: (ms, run) => {
      const timer = setInterval(run, ms);
      timer.unref();

      return () => clearInterval(timer);
    },
    changed
  });
