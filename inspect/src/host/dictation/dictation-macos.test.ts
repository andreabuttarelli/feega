import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HelperEventKind, type HelperEvent } from './dictation-events';
import { macSpawn, macTranscribe, macWarm, type MacPort } from './dictation-macos';

describe('the warm helper on macOS', () => {
  it('is told which process hosts it, so it can leave when the host dies', async () => {
    const opened: string[][] = [];
    const port: MacPort = {
      platform: 'darwin',
      dir: mkdtempSync(join(tmpdir(), 'warm-')),
      exec: async (command, args) => {
        if (command === 'mkfifo') {
          writeFileSync(args[0], '');
        }
        if (command === 'open') {
          opened.push(args);
        }
      }
    };

    await macWarm(port, 'en-US')(() => undefined, '/tmp/take.caf');

    expect(opened[0]).toContain('--warm');
    expect(opened[0].slice(opened[0].indexOf('--host-pid'))[1]).toBe(String(process.pid));
  });

  it('passes the detected BCP-47 locale to Apple speech instead of the system locale', async () => {
    const opened: string[][] = [];
    const port: MacPort = {
      platform: 'darwin',
      dir: mkdtempSync(join(tmpdir(), 'locale-')),
      exec: async (command, args) => {
        if (command === 'mkfifo') {
          writeFileSync(args[0], `${JSON.stringify({ event: 'text', text: 'bonjour', final: true, segments: [] })}\n${JSON.stringify({ event: 'exit' })}\n`);
        }
        if (command === 'open') {
          opened.push(args);
        }
      }
    };

    const heard = await macTranscribe(port, 'en-US')('/tmp/take.caf', 'fr');
    const afterArgs = opened[0].slice(opened[0].indexOf('--args') + 1);

    expect(heard?.text).toBe('bonjour');
    expect(afterArgs[0]).toBe('fr-FR');
    expect(afterArgs[1]).toBe('/tmp/take.caf');
  });
});

const FILE_THREADS = 4;

const said = (event: object) => `${JSON.stringify(event)}\n`;

const quietMac = (opened: string[][]): MacPort => ({
  platform: 'darwin',
  dir: mkdtempSync(join(tmpdir(), 'fifo-')),
  exec: async (command, args) => {
    if (command === 'mkfifo') {
      execFileSync(command, args);
    }
    if (command === 'open') {
      opened.push(args);
    }
  }
});

const pipeOf = (args: string[]) => args[args.indexOf('--stdout') + 1];

describe.skipIf(process.platform !== 'darwin')('the pipe of a helper', () => {
  it('leaves the engine free to read files while helpers are silent', async () => {
    const opened: string[][] = [];
    const port = quietMac(opened);
    await Promise.all(Array.from({ length: FILE_THREADS }, () => macSpawn(port, 'en-US')(() => undefined, '/tmp/take.caf')));

    const answer = await Promise.race([readFile(import.meta.filename, 'utf8').then(() => 'read'), new Promise((done) => setTimeout(done, 1000, 'blocked'))]);
    opened.forEach((args) => appendFileSync(pipeOf(args), said({ event: 'exit' })));

    expect(answer).toBe('read');
  });

  it('hears every line, one cut in the middle of a letter too', async () => {
    const opened: string[][] = [];
    const heard: HelperEvent[] = [];
    const over = new Promise<void>((done) => void macSpawn(quietMac(opened), 'it-IT')((event) => (heard.push(event), event.kind === HelperEventKind.Exit && done()), '/tmp/take.caf'));
    await expect.poll(() => opened.length).toBe(1);
    const line = Buffer.from(said({ event: 'text', text: 'perché', final: true }));
    const cut = line.indexOf(0xa9);

    appendFileSync(pipeOf(opened[0]), line.subarray(0, cut));
    await new Promise((done) => setTimeout(done, 150));
    appendFileSync(pipeOf(opened[0]), Buffer.concat([line.subarray(cut), Buffer.from(said({ event: 'exit' }))]));
    await over;

    expect(heard).toEqual([{ kind: HelperEventKind.Text, text: 'perché', final: true, segments: [] }, { kind: HelperEventKind.Exit }]);
  });

  it('tells a recording helper too which process hosts it', async () => {
    const opened: string[][] = [];
    await macSpawn(quietMac(opened), 'en-US')(() => undefined, '/tmp/take.caf');
    appendFileSync(pipeOf(opened[0]), said({ event: 'exit' }));

    expect(opened[0].slice(opened[0].indexOf('--host-pid'))[1]).toBe(String(process.pid));
  });
});
