import { mkdtempSync, writeFileSync, existsSync, openSync, writeSync, closeSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HelperEventKind, type HelperEvent } from './dictation-events';
import { macSpawn, macSupported, type MacPort } from './dictation-macos';

const WAIT_MS = 4000;

const eventually = async (check: () => boolean) => {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > WAIT_MS) {
      throw new Error('timed out');
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

function rig(platform: NodeJS.Platform = 'darwin', toolchain = true) {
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
      writeFileSync(args[0], '');
    }
    if (command === 'open') {
      const fd = openSync(args[args.indexOf('--stdout') + 1], 'a');
      for (const line of lines) {
        writeSync(fd, `${line}\n`);
      }
      closeSync(fd);
    }
  };
  return { port: { platform, dir, exec } as MacPort, calls, lines, dir };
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
    await macSpawn(t.port)((e) => void seen.push(e), '/tmp/a.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));
    await macSpawn(t.port)(() => undefined, '/tmp/a.caf');
    expect(t.calls.filter(([command]) => command === 'swiftc')).toHaveLength(1);
    expect(existsSync(join(t.dir, 'Feega Dictation.app', 'Contents', 'Info.plist'))).toBe(true);
  });

  it('records without picking a language and relays the helper events in order', async () => {
    const t = rig();
    t.lines.push('{"event":"pid","pid":999999}', '{"event":"ready"}', '{"event":"text","text":"ciao","final":false}', '{"event":"text","text":"ciao mondo","final":true}', '{"event":"exit"}');
    const seen: HelperEvent[] = [];
    await macSpawn(t.port)((e) => void seen.push(e), '/tmp/a.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));
    expect(t.calls.find(([command]) => command === 'open')?.slice(-3)).toEqual(['-', '--record', '/tmp/a.caf']);
    expect(seen.map((e) => e.kind)).toEqual([HelperEventKind.Pid, HelperEventKind.Ready, HelperEventKind.Text, HelperEventKind.Text, HelperEventKind.Exit]);
    expect(readdirSync(t.dir).filter((name) => name.endsWith('.fifo'))).toEqual([]);
  });

  it('keeps the audio in the file it is given', async () => {
    const t = rig();
    t.lines.push('{"event":"exit"}');
    const seen: HelperEvent[] = [];
    await macSpawn(t.port)((e) => void seen.push(e), '/tmp/talk/audio.caf');
    await eventually(() => seen.some((e) => e.kind === HelperEventKind.Exit));
    expect(t.calls.find(([command]) => command === 'open')?.slice(-3)).toEqual(['-', '--record', '/tmp/talk/audio.caf']);
  });
});
