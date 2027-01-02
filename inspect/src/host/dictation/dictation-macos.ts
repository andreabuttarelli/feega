import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { DICTATE_SOURCE } from './dictate-source';
import { pipeLines } from './pipe-lines';
import type { Helper } from './dictation';
import type { Transcript } from './whisper';
import { EngineFailure, FailureKind } from './engine-order';
import { appleLocaleOf } from './speech-packs';
import { HelperError, HelperEventKind, ModelState, helperEventOf, type HelperEvent } from './dictation-events';

const run = promisify(execFile);

const APP = 'Feega Dictation.app';
const EXECUTABLE = 'dictate';
const VERSION_FILE = 'version';
const FIRST_SIGN_OF_LIFE_MS = 20_000;
const ALIVE_CHECK_MS = 1000;
const CHECK_FLAG = '--check';
const WARM_FLAG = '--warm';
const HOST_PID_FLAG = '--host-pid';
const MODEL_STATUS_FLAG = '--model-status';
const INSTALL_MODEL_FLAG = '--install-model';
const APPLE_ANSWER_MS = 45_000;

export const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>app.feega.dictation</string>
<key>CFBundleName</key><string>Feega Dictation</string>
<key>CFBundleExecutable</key><string>${EXECUTABLE}</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSUIElement</key><true/>
<key>NSMicrophoneUsageDescription</key><string>Feega listens while you dictate a message. Recognition runs on your computer.</string>
<key>NSSpeechRecognitionUsageDescription</key><string>Feega turns your voice into text on your computer.</string>
</dict></plist>
`;

const VERSION = createHash('sha1').update(DICTATE_SOURCE).update(PLIST).digest('hex');

export type MacPort = {
  platform: NodeJS.Platform;
  dir: string;
  bundled?: string;
  exec: (command: string, args: string[]) => Promise<unknown>;
};

export const machinePort = (dir: string, bundled?: string): MacPort => ({ platform: process.platform, dir, bundled, exec: (command, args) => run(command, args) });

const compiledApp = (port: MacPort) => join(port.dir, APP);

const executableOf = (app: string) => join(app, 'Contents', 'MacOS', EXECUTABLE);

const shipped = async (port: MacPort): Promise<string | null> => (port.bundled && (await access(executableOf(port.bundled)).then(() => true, () => false)) ? port.bundled : null);

const appOf = async (port: MacPort) => (await shipped(port)) ?? compiledApp(port);

async function built(port: MacPort): Promise<boolean> {
  const stored = await readFile(join(compiledApp(port), VERSION_FILE), 'utf8').catch(() => '');
  return stored === VERSION;
}

export async function macSupported(port: MacPort): Promise<boolean> {
  if (port.platform !== 'darwin') {
    return false;
  }
  if ((await shipped(port)) || (await built(port))) {
    return true;
  }
  return port.exec('xcode-select', ['-p']).then(() => true, () => false);
}

async function build(port: MacPort) {
  if ((await shipped(port)) || (await built(port))) {
    return;
  }
  const app = compiledApp(port);
  const macos = join(app, 'Contents', 'MacOS');
  const source = join(port.dir, 'dictate.swift');
  await rm(app, { recursive: true, force: true });
  await mkdir(macos, { recursive: true });
  await writeFile(source, DICTATE_SOURCE);
  await writeFile(join(app, 'Contents', 'Info.plist'), PLIST);
  await port.exec('swiftc', ['-O', source, '-o', join(macos, EXECUTABLE)]);
  await port.exec('codesign', ['--force', '-s', '-', app]);
  await writeFile(join(app, VERSION_FILE), VERSION);
}

async function launch(port: MacPort, args: string[], on: (event: HelperEvent) => void): Promise<Helper> {
  await mkdir(port.dir, { recursive: true });
  await build(port);
  const fifo = join(port.dir, `out-${process.pid}-${Date.now()}.fifo`);
  await port.exec('mkfifo', [fifo]);
  let pid = 0;
  let alive: NodeJS.Timeout | null = null;
  let first: NodeJS.Timeout | null = null;
  let over = false;

  const finish = () => {
    if (over) {
      return;
    }
    over = true;
    first && clearTimeout(first);
    alive && clearInterval(alive);
    closePipe();
    void rm(fifo, { force: true });
    on({ kind: HelperEventKind.Exit });
  };

  const fail = () => {
    on({ kind: HelperEventKind.Error, code: HelperError.NoInput });
    finish();
  };

  const heard = (event: HelperEvent) => {
    if (event.kind === HelperEventKind.Pid) {
      pid = event.pid;
      first && clearTimeout(first);
      alive = setInterval(() => isRunning(pid) || finish(), ALIVE_CHECK_MS);
    }
    if (event.kind === HelperEventKind.Exit) {
      finish();
      return;
    }
    on(event);
  };

  const closePipe = pipeLines(fifo, (line) => {
    const event = helperEventOf(line);
    event && heard(event);
  });
  first = setTimeout(fail, FIRST_SIGN_OF_LIFE_MS);
  await port.exec('open', ['-n', '-a', await appOf(port), '--stdout', fifo, '--args', ...args, HOST_PID_FLAG, String(process.pid)]).catch(fail);
  return { stop: () => pid > 0 && isRunning(pid) && process.kill(pid, 'SIGINT'), wake: () => pid > 0 && isRunning(pid) && process.kill(pid, 'SIGUSR1') };
}

export const macSpawn = (port: MacPort, locale: string) => (on: (event: HelperEvent) => void, recordTo: string): Promise<Helper> => launch(port, [locale, '--record', recordTo], on);

export const macWarm = (port: MacPort, locale: string) => async (on: (event: HelperEvent) => void, recordTo: string): Promise<Helper> => {
  if (await shipped(port)) {
    throw new Error('the shipped helper cannot be prepared ahead');
  }

  return launch(port, [locale, '--record', recordTo, WARM_FLAG], on);
};

function modelWork(port: MacPort, locale: string, flag: string, fallback: ModelState): Promise<ModelState> {
  return new Promise<ModelState>((resolve) => {
    let state = fallback;
    const on = (event: HelperEvent) => {
      if (event.kind === HelperEventKind.Model) {
        state = event.state;
      } else if (event.kind === HelperEventKind.Exit || event.kind === HelperEventKind.Error) {
        resolve(state);
      }
    };
    launch(port, [locale, flag], on).catch(() => resolve(fallback));
  });
}

export const macModel = (port: MacPort, locale: string) => async (): Promise<ModelState> => ((await shipped(port)) ? ModelState.Ready : modelWork(port, locale, MODEL_STATUS_FLAG, ModelState.Unsupported));

export const macInstallModel = (port: MacPort, locale: string) => async (): Promise<ModelState> => ((await shipped(port)) ? ModelState.Missing : modelWork(port, locale, INSTALL_MODEL_FLAG, ModelState.Missing));

export async function macWorks(port: MacPort, locale: string): Promise<boolean> {
  if (!(await macSupported(port))) {
    return false;
  }

  return new Promise<boolean>((resolve) => {
    const on = (event: HelperEvent) => {
      if (event.kind === HelperEventKind.Engine) {
        resolve(true);
      } else if (event.kind === HelperEventKind.Error || event.kind === HelperEventKind.Exit) {
        resolve(false);
      }
    };
    launch(port, [locale, CHECK_FLAG], on).catch(() => resolve(false));
  });
}

export function macTranscribe(port: MacPort, locale: string) {
  return (audio: string, language?: string): Promise<Transcript | null> =>
    new Promise((resolve, reject) => {
      let heard: Transcript | null = null;
      const target = language ? appleLocaleOf(language, locale) : locale;
      const on = (event: HelperEvent) => {
        if (event.kind === HelperEventKind.Text && event.final) {
          heard = { text: event.text, segments: event.segments };
        } else if (event.kind === HelperEventKind.Error) {
          reject(new EngineFailure(event.code === HelperError.Denied ? FailureKind.Permission : FailureKind.Service, `Apple speech: ${event.code}`));
        } else if (event.kind === HelperEventKind.Exit) {
          resolve(heard);
        }
      };
      launch(port, [target, audio], on).then((helper) => {
        const giveUp = setTimeout(() => {
          helper.stop();
          reject(new EngineFailure(FailureKind.Service, 'Apple speech: no answer, check the permission prompt'));
        }, APPLE_ANSWER_MS);
        giveUp.unref();
      }, reject);
    });
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
