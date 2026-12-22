import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, openSync, writeSync, closeSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HelperEventKind, type HelperEvent } from './dictation-events';
import { macSpawn, macSupported, macWorks, type MacPort } from './dictation-macos';

const WAIT_MS = 4000;
const HELPER_START_MS = 100;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function rig(platform: NodeJS.Platform = 'darwin', toolchain = true, shipped = false) {
  const dir = mkdtempSync(join(tmpdir(), 'dictation-'));
  const calls: string[][] = [];
  const lines: string[] = [];
  const exec: MacPort['exec'] = async (command, args) => {
    calls.push([command, ...args]);
    if (command === 'xcode-select' && !toolchain) {
      throw new Error('no tools');
    }
    if (command === 'swiftc') {
      writeFileSync(args[args.indexOf('-o') + 1], '');
    }
    if (command === 'mkfifo') {
      execFileSync('mkfifo', args);
    }
    if (command === 'open') {
      await new Promise((resolve) => setTimeout(resolve, HELPER_START_MS));
      const fd = openSync(args[args.indexOf('--stdout') + 1], 'a');
      for (const line of lines) {
        writeSync(fd, `${line}\n`);
      }
      closeSync(fd);
    }
  };
  const bundled = join(dir, 'shipped', 'Feega Dictation.app');
  if (shipped) {
    mkdirSync(join(bundled, 'Contents', 'MacOS'), { recursive: true });
    writeFileSync(join(bundled, 'Contents', 'MacOS', 'dictate'), '');
  }

  return { port: { platform, dir, exec, bundled } as MacPort, calls, lines, dir, bundled };
}

describe('dictation helper on macOS', () => {
  it('is offered on a Mac with the developer tools', async () => {
    expect(await macSupported(rig().port)).toBe(true);
  });

  it('is not offered on other systems', async () => {
    expect(await macSupported(rig('linux').port)).toBe(false);
    expect(await macSupported(rig('win32').port)).toBe(false);
  });

  it('is not offered without the developer tools to build it', async () => {
    expect(await macSupported(rig('darwin', false).port)).toBe(false);
  });

  it('builds the app once, then reuses it', async () => {
    const t = rig();
    t.lines.push('{"event":"exit"}');
    const seen: HelperEvent[] = [];
    await macSpawn(t.port, 'it-IT')((e) => void seen.push(e), '/tmp/a.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));
    await macSpawn(t.port, 'it-IT')(() => undefined, '/tmp/a.caf');
    expect(t.calls.filter(([command]) => command === 'swiftc')).toHaveLength(1);
    expect(existsSync(join(t.dir, 'Feega Dictation.app', 'Contents', 'Info.plist'))).toBe(true);
  });

  it('records with the language it is given and relays the helper events in order', async () => {
    const t = rig();
    t.lines.push('{"event":"pid","pid":999999}', '{"event":"ready"}', '{"event":"text","text":"ciao","final":false}', '{"event":"text","text":"ciao mondo","final":true}', '{"event":"exit"}');
    const seen: HelperEvent[] = [];
    await macSpawn(t.port, 'it-IT')((e) => void seen.push(e), '/tmp/a.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));
    expect(t.calls.find(([command]) => command === 'open')?.slice(-3)).toEqual(['it-IT', '--record', '/tmp/a.caf']);
    expect(seen.map((e) => e.kind)).toEqual([HelperEventKind.Pid, HelperEventKind.Ready, HelperEventKind.Text, HelperEventKind.Text, HelperEventKind.Exit]);
    expect(readdirSync(t.dir).filter((name) => name.endsWith('.fifo'))).toEqual([]);
  });

  it('keeps the audio in the file it is given', async () => {
    const t = rig();
    t.lines.push('{"event":"exit"}');
    const seen: HelperEvent[] = [];
    await macSpawn(t.port, 'it-IT')((e) => void seen.push(e), '/tmp/talk/audio.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));
    expect(t.calls.find(([command]) => command === 'open')?.slice(-3)).toEqual(['it-IT', '--record', '/tmp/talk/audio.caf']);
  });

  it('is offered with the shipped helper even without developer tools', async () => {
    expect(await macSupported(rig('darwin', false, true).port)).toBe(true);
  });

  it('opens the shipped helper and never compiles one', async () => {
    const t = rig('darwin', true, true);
    t.lines.push('{"event":"exit"}');
    const seen: HelperEvent[] = [];
    await macSpawn(t.port, 'en-US')((e) => void seen.push(e), '/tmp/a.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));

    expect(t.calls.some(([command]) => command === 'swiftc')).toBe(false);
    expect(t.calls.find(([command]) => command === 'open')?.[3]).toBe(t.bundled);
  });

  it('compiles its own helper when none is shipped', async () => {
    const t = rig('darwin', true, false);
    t.lines.push('{"event":"exit"}');
    await macSpawn(t.port, 'en-US')(() => undefined, '/tmp/a.caf');

    expect(t.calls.some(([command]) => command === 'swiftc')).toBe(true);
  });
});

describe('does Apple speech work here', () => {
  it('is yes when the helper names an engine for the language', async () => {
    const t = rig('darwin', true, true);
    t.lines.push('{"event":"pid","pid":999999}', '{"event":"engine","name":"analyzer"}', '{"event":"exit"}');

    expect(await macWorks(t.port, 'en-US')).toBe(true);
    expect(t.calls.find(([command]) => command === 'open')?.slice(-2)).toEqual(['en-US', '--check']);
  });

  it('is no when the helper says the language is unavailable', async () => {
    const t = rig('darwin', true, true);
    t.lines.push('{"event":"error","code":"unavailable"}', '{"event":"exit"}');

    expect(await macWorks(t.port, 'en-US')).toBe(false);
  });

  it('is no off macOS, without running anything', async () => {
    const t = rig('linux', true, true);

    expect(await macWorks(t.port, 'en-US')).toBe(false);
    expect(t.calls).toEqual([]);
  });

  it('is no without a helper to ask', async () => {
    expect(await macWorks(rig('darwin', false, false).port, 'en-US')).toBe(false);
  });
});
