import { describe, expect, it } from 'vitest';
import { deviceIdFor, deviceIdOf, nodeDeviceId, type MachineProbes } from './device-id';
import type { InstallStore } from './usage';

const RAW = '9F1C2A3B-1111-2222-3333-1234567890AB';
const STORED = '3f1c9a52-5b0e-4c1d-9a54-0d2f6f1e7a10';

const memory = (initial?: string): InstallStore & { saved: () => string | undefined } => {
  let value = initial;
  return { get: () => value, set: (id) => void (value = id), saved: () => value };
};

const probes = (over: Partial<MachineProbes> = {}): MachineProbes => ({
  platform: 'linux',
  read: () => {
    throw new Error('missing');
  },
  run: () => {
    throw new Error('missing');
  },
  ...over
});

describe('deviceIdOf', () => {
  it('is 32 hex characters, stable, and never contains the raw id', () => {
    const id = deviceIdOf(RAW);

    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(deviceIdOf(RAW)).toBe(id);
    expect(id).not.toContain(RAW.toLowerCase().slice(0, 8));
    expect(deviceIdOf('another')).not.toBe(id);
  });
});

describe('deviceIdFor', () => {
  it('reads /etc/machine-id on linux', () => {
    const reads: string[] = [];
    const id = deviceIdFor(probes({ read: (path) => (reads.push(path), `${RAW}\n`) }), memory());

    expect(reads).toEqual(['/etc/machine-id']);
    expect(id).toBe(deviceIdOf(RAW));
  });

  it('reads IOPlatformUUID with ioreg on macOS', () => {
    const out = `  | {\n  |   "IOPlatformUUID" = "${RAW}"\n  | }`;
    const calls: string[][] = [];
    const id = deviceIdFor(probes({ platform: 'darwin', run: (command, args) => (calls.push([command, ...args]), out) }), memory());

    expect(calls[0][0]).toBe('ioreg');
    expect(id).toBe(deviceIdOf(RAW));
  });

  it('reads MachineGuid from the registry on Windows', () => {
    const out = `\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Cryptography\r\n    MachineGuid    REG_SZ    ${RAW}\r\n`;
    const id = deviceIdFor(probes({ platform: 'win32', run: () => out }), memory());

    expect(id).toBe(deviceIdOf(RAW));
  });

  it('falls back to a random id kept in the config dir, the same on the next run', () => {
    const store = memory();
    const first = deviceIdFor(probes(), store);

    expect(store.saved()).toMatch(/^[0-9a-f-]{36}$/);
    expect(deviceIdFor(probes(), store)).toBe(first);
    expect(first).not.toBe(deviceIdOf(RAW));
  });

  it('uses the stored fallback instead of a new one', () => {
    expect(deviceIdFor(probes(), memory(STORED))).toBe(deviceIdOf(STORED));
  });

  it('treats an empty machine id as missing', () => {
    expect(deviceIdFor(probes({ read: () => '  \n' }), memory(STORED))).toBe(deviceIdOf(STORED));
  });
});

describe('nodeDeviceId', () => {
  it('is the id every run on this computer sends', () => {
    expect(nodeDeviceId()).toMatch(/^[0-9a-f]{32}$/);
    expect(nodeDeviceId()).toBe(nodeDeviceId());
  });
});
