import { execFile } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Battery } from './hold-policy';

export type BatteryPorts = { run: (file: string, args: string[]) => Promise<string>; read: (path: string) => string | null; list: (dir: string) => string[] };

const MAINS: Battery = { onBattery: false, percent: null };
const COMMAND_MS = 5000;
const POWER_SUPPLY_DIR = '/sys/class/power_supply';
const WINDOWS_DISCHARGING = 1;
const WINDOWS_QUERY = 'Get-CimInstance Win32_Battery | Select-Object BatteryStatus,EstimatedChargeRemaining | ConvertTo-Json -Compress';

export const macBattery = (text: string): Battery => {
  const percent = text.match(/(\d+)%/);

  return { onBattery: /Battery Power/.test(text), percent: percent ? Number(percent[1]) : null };
};

export const linuxBattery = (cells: { status: string; capacity: string }[]): Battery => {
  const cell = cells[0];
  if (!cell) {
    return MAINS;
  }

  const percent = Number.parseInt(cell.capacity, 10);

  return { onBattery: cell.status.trim() === 'Discharging', percent: Number.isNaN(percent) ? null : percent };
};

export const windowsBattery = (json: string): Battery => {
  const parsed: unknown = json.trim() ? JSON.parse(json) : [];
  const cell = (Array.isArray(parsed) ? parsed[0] : parsed) as { BatteryStatus?: number; EstimatedChargeRemaining?: number } | undefined;
  if (!cell) {
    return MAINS;
  }

  return { onBattery: cell.BatteryStatus === WINDOWS_DISCHARGING, percent: cell.EstimatedChargeRemaining ?? null };
};

const READERS: Record<string, (ports: BatteryPorts) => Promise<Battery>> = {
  darwin: async (ports) => macBattery(await ports.run('pmset', ['-g', 'batt'])),
  linux: async (ports) =>
    linuxBattery(
      ports
        .list(POWER_SUPPLY_DIR)
        .filter((name) => name.startsWith('BAT'))
        .map((name) => ({ status: ports.read(join(POWER_SUPPLY_DIR, name, 'status')) ?? '', capacity: ports.read(join(POWER_SUPPLY_DIR, name, 'capacity')) ?? '' }))
    ),
  win32: async (ports) => windowsBattery(await ports.run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_QUERY]))
};

export const readBattery = async (platform: string, ports: BatteryPorts): Promise<Battery> => {
  const reader = READERS[platform];
  if (!reader) {
    return MAINS;
  }

  try {
    return await reader(ports);
  } catch {
    return MAINS;
  }
};

export const realBatteryPorts: BatteryPorts = {
  run: (file, args) => new Promise((resolve, reject) => execFile(file, args, { timeout: COMMAND_MS, windowsHide: true }, (error, out) => (error ? reject(error) : resolve(out)))),
  read: (path) => {
    try {
      return readFileSync(path, 'utf8');
    } catch {
      return null;
    }
  },
  list: (dir) => {
    try {
      return readdirSync(dir);
    } catch {
      return [];
    }
  }
};
