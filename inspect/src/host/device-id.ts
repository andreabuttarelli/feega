import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileInstallStore, installOf, type InstallStore } from './usage';
import { feegaHome } from './feega-home';

const DEVICE_SALT = 'feega-device-v1';
const DEVICE_ID_LENGTH = 32;
const DEVICE_FILE = join('.config', 'feega', 'device.json');
const EXEC_TIMEOUT_MS = 3000;
const LINUX_MACHINE_ID = '/etc/machine-id';
const MAC_UUID = /"IOPlatformUUID"\s*=\s*"([^"]+)"/;
const WINDOWS_GUID = /MachineGuid\s+REG_SZ\s+(\S+)/;

export type MachineProbes = { platform: NodeJS.Platform; read: (path: string) => string; run: (command: string, args: string[]) => string };

export const nodeMachineProbes = (): MachineProbes => ({
  platform: process.platform,
  read: (path) => readFileSync(path, 'utf8'),
  run: (command, args) => execFileSync(command, args, { encoding: 'utf8', timeout: EXEC_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'ignore'] })
});

const MACHINE_ID: Partial<Record<NodeJS.Platform, (probes: MachineProbes) => string | undefined>> = {
  darwin: ({ run }) => run('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice']).match(MAC_UUID)?.[1],
  win32: ({ run }) => run('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid']).match(WINDOWS_GUID)?.[1],
  linux: ({ read }) => read(LINUX_MACHINE_ID).trim()
};

const machineIdOf = (probes: MachineProbes): string | null => {
  try {
    return MACHINE_ID[probes.platform]?.(probes)?.trim() || null;
  } catch {
    return null;
  }
};

export const deviceIdOf = (raw: string): string => createHash('sha256').update(`${DEVICE_SALT}${raw}`).digest('hex').slice(0, DEVICE_ID_LENGTH);

export const fileDeviceStore = (path: string = join(feegaHome(), DEVICE_FILE)): InstallStore => fileInstallStore(path);

export const nodeDeviceId = (): string => deviceIdFor(nodeMachineProbes(), fileDeviceStore());

export const deviceIdFor = (probes: MachineProbes, fallback: InstallStore, newId: () => string = randomUUID): string => deviceIdOf(machineIdOf(probes) ?? installOf(fallback, newId).installId);
