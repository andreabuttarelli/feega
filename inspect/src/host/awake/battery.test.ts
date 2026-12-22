import { describe, expect, it } from 'vitest';
import { linuxBattery, macBattery, readBattery, windowsBattery, type BatteryPorts } from './battery';

const MAC_BATTERY = "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t64%; discharging; 3:10 remaining present: true\n";
const MAC_PLUGGED = "Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true\n";
const MAC_DESKTOP = "Now drawing from 'AC Power'\n";

const none: BatteryPorts = { run: async () => '', read: () => null, list: () => [] };

describe('macBattery', () => {
  it('reads battery power and the percent', () => {
    expect(macBattery(MAC_BATTERY)).toEqual({ onBattery: true, percent: 64 });
  });

  it('reads the charger', () => {
    expect(macBattery(MAC_PLUGGED)).toEqual({ onBattery: false, percent: 100 });
  });

  it('a Mac without a battery is on the mains', () => {
    expect(macBattery(MAC_DESKTOP)).toEqual({ onBattery: false, percent: null });
  });
});

describe('linuxBattery', () => {
  it('discharging is battery', () => {
    expect(linuxBattery([{ status: 'Discharging\n', capacity: '17\n' }])).toEqual({ onBattery: true, percent: 17 });
  });

  it('charging is mains', () => {
    expect(linuxBattery([{ status: 'Charging\n', capacity: '40\n' }])).toEqual({ onBattery: false, percent: 40 });
  });

  it('no battery is mains', () => {
    expect(linuxBattery([])).toEqual({ onBattery: false, percent: null });
  });
});

describe('windowsBattery', () => {
  it('status 1 is discharging', () => {
    expect(windowsBattery('{"BatteryStatus":1,"EstimatedChargeRemaining":55}')).toEqual({ onBattery: true, percent: 55 });
  });

  it('status 2 is the charger', () => {
    expect(windowsBattery('[{"BatteryStatus":2,"EstimatedChargeRemaining":80}]')).toEqual({ onBattery: false, percent: 80 });
  });

  it('no output is mains', () => {
    expect(windowsBattery('')).toEqual({ onBattery: false, percent: null });
  });
});

describe('readBattery', () => {
  it('asks pmset on macOS', async () => {
    const asked: string[][] = [];
    const ports = { ...none, run: async (file: string, args: string[]) => (asked.push([file, ...args]), MAC_BATTERY) };

    expect(await readBattery('darwin', ports)).toEqual({ onBattery: true, percent: 64 });
    expect(asked).toEqual([['pmset', '-g', 'batt']]);
  });

  it('reads the BAT folders on Linux', async () => {
    const files: Record<string, string> = { '/sys/class/power_supply/BAT0/status': 'Discharging', '/sys/class/power_supply/BAT0/capacity': '12' };
    const ports = { ...none, list: () => ['AC', 'BAT0'], read: (path: string) => files[path] ?? null };

    expect(await readBattery('linux', ports)).toEqual({ onBattery: true, percent: 12 });
  });

  it('a failing reader falls back to mains and never throws', async () => {
    const ports = { ...none, run: async () => Promise.reject(new Error('no pmset')) };

    expect(await readBattery('darwin', ports)).toEqual({ onBattery: false, percent: null });
  });

  it('an unknown platform is mains', async () => {
    expect(await readBattery('plan9', none)).toEqual({ onBattery: false, percent: null });
  });
});
