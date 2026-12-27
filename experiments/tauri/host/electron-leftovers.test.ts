import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endElectronLeftovers } from './electron-leftovers';

const COMMAND = 'sleep 61';
const TAURI_DIR = 'app.feega.desktop';

let root: string;
let orphan: number;
let engine: ChildProcess;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const startOrphan = () => Number(execFileSync('/bin/sh', ['-c', 'set -m; sleep 61 >/dev/null 2>&1 & echo $!'], { encoding: 'utf8' }));

const record = (pids: number[]) => {
  mkdirSync(join(root, 'Feega'), { recursive: true });
  writeFileSync(join(root, 'Feega', 'pids.json'), JSON.stringify(pids.map((pid) => ({ pid, command: COMMAND }))));
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'feega-leftovers-'));
  orphan = startOrphan();
  engine = spawn('sleep', ['61'], { detached: true, stdio: 'ignore' });
});

afterEach(() => {
  engine.kill('SIGKILL');
  alive(orphan) && process.kill(orphan, 'SIGKILL');
  rmSync(root, { recursive: true, force: true });
});

describe.skipIf(process.platform === 'win32')('engines left by the Electron app', () => {
  it('ends an engine whose app is gone and spares one whose app still runs', async () => {
    record([orphan, engine.pid!]);

    expect(endElectronLeftovers(join(root, TAURI_DIR))).toEqual([orphan]);

    await vi.waitFor(() => expect(alive(orphan)).toBe(false));
    expect(alive(engine.pid!)).toBe(true);
    expect(JSON.parse(readFileSync(join(root, 'Feega', 'pids.json'), 'utf8'))).toHaveLength(2);
  });

  it('spares an orphan that reused a recorded pid', () => {
    mkdirSync(join(root, 'Feega'));
    writeFileSync(join(root, 'Feega', 'pids.json'), JSON.stringify([{ pid: orphan, command: 'Feega cli.cjs /app' }]));

    expect(endElectronLeftovers(join(root, TAURI_DIR))).toEqual([]);
    expect(alive(orphan)).toBe(true);
  });

  it('creates nothing when the Electron app was never there', () => {
    expect(endElectronLeftovers(join(root, TAURI_DIR))).toEqual([]);
    expect(existsSync(join(root, 'Feega'))).toBe(false);
  });

  it('leaves a custom data folder alone', () => {
    record([orphan]);

    expect(endElectronLeftovers(join(root, 'custom'))).toEqual([]);
    expect(alive(orphan)).toBe(true);
  });
});
