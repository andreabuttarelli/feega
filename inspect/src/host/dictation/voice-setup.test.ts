import { describe, expect, it, vi } from 'vitest';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { voiceSetup, type SetupPort } from './voice-setup';

const HOME = '/home/u';
const MODEL_DIR = `${HOME}/.feega/whisper`;
const MODEL = { url: 'https://models.test/ggml-base.bin', file: 'ggml-base.bin', bytes: 1000, sha256: 'abc' };
const CLI = '/opt/homebrew/bin/whisper-cli';
const BREW = '/opt/homebrew/bin/brew';
const MODEL_PATH = `${MODEL_DIR}/ggml-base.bin`;

type Options = { platform?: NodeJS.Platform; files?: string[]; binding?: 'present' | 'installs' | 'fails'; brew?: boolean; download?: { bytes: number; sha256: string }; installs?: boolean; auto?: boolean; locked?: boolean; hold?: Promise<void>; apple?: boolean };

function rig(options: Options = {}) {
  const { platform = 'darwin', files = [], binding = 'fails', brew = true, download = { bytes: MODEL.bytes, sha256: MODEL.sha256 }, installs = true, auto = true, locked = false, hold, apple = false } = options;
  const lock = { held: locked, taken: 0, released: 0 };
  const engine = { loadable: binding === 'present', installs: 0 };
  const present = new Set(files);
  const posted: ViewMessage[] = [];
  const calls: string[][] = [];
  const downloads: string[] = [];
  const port: SetupPort = {
    platform,
    whisper: {
      home: HOME,
      env: {},
      exists: async (path) => present.has(path),
      list: async (dir) => [...present].filter((path) => path.startsWith(`${dir}/`)).map((path) => path.split('/').at(-1)!),
      exec: async () => undefined,
      read: async () => '',
      remove: async (path) => void present.delete(path)
    },
    apple: async () => apple,
    autoSetup: auto,
    lock: {
      take: async () => {
        if (lock.held) {
          return false;
        }
        lock.held = true;
        lock.taken += 1;
        return true;
      },
      release: async () => {
        lock.held = false;
        lock.released += 1;
      }
    },
    model: MODEL,
    binding: {
      ready: async () => engine.loadable,
      install: async () => {
        engine.installs += 1;
        engine.loadable = binding === 'installs';

        return engine.loadable;
      }
    },
    brewPath: async () => (brew ? BREW : null),
    exec: async (command, args) => {
      calls.push([command, ...args]);
      installs && present.add(CLI);
    },
    download: async (url, to, onBytes) => {
      downloads.push(url);
      await hold;
      onBytes(download.bytes / 2);
      onBytes(download.bytes);
      present.add(to);
      return download;
    },
    place: async (from, to) => {
      present.delete(from);
      present.add(to);
    },
    post: (message) => void posted.push(message)
  };
  const states = () => posted.map((m) => (m.kind === ToView.Dictation ? m.state : null));
  const percents = () => posted.flatMap((m) => (m.kind === ToView.Dictation && m.percent !== undefined ? [m.percent] : []));
  const last = () => posted.at(-1) as Extract<ViewMessage, { kind: ToView.Dictation }>;
  const keptModel = () => [...present].some((path) => path.includes('ggml-base'));

  return { setup: voiceSetup(port), posted, calls, engine, downloads, lock, states, percents, last, keptModel };
}

const READY_FILES = [CLI, MODEL_PATH];

describe('what the voice button shows', () => {
  it('is ready when the program and the model are there', async () => {
    expect(await rig({ files: READY_FILES }).setup.readiness()).toBe(DictationState.Ready);
  });

  it('needs setup, not unavailable, when the model is missing', async () => {
    expect(await rig({ files: [CLI] }).setup.readiness()).toBe(DictationState.NeedsSetup);
  });

  it('needs setup when the program is missing', async () => {
    expect(await rig({ files: [MODEL_PATH] }).setup.readiness()).toBe(DictationState.NeedsSetup);
  });

});

describe('the one-time setup', () => {
  it('does nothing when voice is already ready, and says to record', async () => {
    const t = rig({ files: READY_FILES });

    expect(await t.setup.ready()).toBe(true);
    expect(t.posted).toEqual([]);
  });

  it('downloads the model with progress, then is ready, and does not record yet', async () => {
    const t = rig({ files: [CLI] });

    expect(await t.setup.ready()).toBe(false);
    expect(t.downloads).toEqual([MODEL.url]);
    expect(t.states().at(-1)).toBe(DictationState.Ready);
    expect(t.states().slice(0, -1).every((state) => state === DictationState.SettingUp)).toBe(true);
    expect(t.percents()).toEqual([0, 50, 100]);
    expect(await t.setup.readiness()).toBe(DictationState.Ready);
    expect(t.last().notice).toBeUndefined();
  });

  it('records on the next click', async () => {
    const t = rig({ files: [CLI] });
    await t.setup.ready();

    expect(await t.setup.ready()).toBe(true);
  });

  it('installs the program with brew when it is missing', async () => {
    const t = rig({ files: [MODEL_PATH] });
    await t.setup.ready();

    expect(t.calls).toEqual([[BREW, 'install', 'whisper-cpp']]);
    expect(t.last().state).toBe(DictationState.Ready);
  });

  it('tells the command to run when brew is missing', async () => {
    const t = rig({ files: [MODEL_PATH], brew: false });
    await t.setup.ready();

    expect(t.calls).toEqual([]);
    expect(t.last().state).toBe(DictationState.NeedsSetup);
    expect(t.last().notice).toContain('brew install whisper-cpp');
  });

  it('refuses a model of the wrong size and keeps nothing', async () => {
    const t = rig({ files: [CLI], download: { bytes: 10, sha256: MODEL.sha256 } });
    await t.setup.ready();

    expect(t.last().state).toBe(DictationState.NeedsSetup);
    expect(t.last().notice).toMatch(/download/i);
    expect(t.keptModel()).toBe(false);
  });

  it('refuses a model with the wrong hash', async () => {
    const t = rig({ files: [CLI], download: { bytes: MODEL.bytes, sha256: 'nope' } });
    await t.setup.ready();

    expect(t.last().state).toBe(DictationState.NeedsSetup);
    expect(t.keptModel()).toBe(false);
  });

  it('says so when brew fails', async () => {
    const t = rig({ files: [MODEL_PATH], installs: false });
    await t.setup.ready();

    expect(t.last().state).toBe(DictationState.NeedsSetup);
    expect(t.last().notice).toContain('brew install whisper-cpp');
  });

  it('runs once when clicked twice during setup', async () => {
    const t = rig({ files: [CLI] });
    await Promise.all([t.setup.ready(), t.setup.ready()]);

    expect(t.downloads).toEqual([MODEL.url]);
  });

});

describe('the background setup at session start', () => {
  const notices = (t: ReturnType<typeof rig>) => t.posted.flatMap((m) => (m.kind === ToView.Dictation && m.notice ? [m.notice] : []));

  it('starts by itself when setup is needed, and ends ready without a notice', async () => {
    const t = rig({ files: [CLI] });
    await t.setup.auto();

    expect(t.downloads).toEqual([MODEL.url]);
    expect(t.last().state).toBe(DictationState.Ready);
    expect(notices(t)).toEqual([]);
  });

  it('shows the progress while it runs', async () => {
    const t = rig({ files: [CLI] });
    await t.setup.auto();

    expect(t.percents()).toEqual([0, 50, 100]);
  });

  it('does nothing when voice is already ready', async () => {
    const t = rig({ files: READY_FILES });
    await t.setup.auto();

    expect(t.posted).toEqual([]);
    expect(t.lock.taken).toBe(0);
  });

  it('does nothing when auto setup is disabled', async () => {
    const t = rig({ files: [CLI], auto: false });
    await t.setup.auto();

    expect(t.downloads).toEqual([]);
    expect(t.calls).toEqual([]);
    expect(t.posted).toEqual([]);
  });

  it('runs once when Talk is clicked while it runs', async () => {
    const t = rig({ files: [CLI] });
    await Promise.all([t.setup.auto(), t.setup.ready()]);

    expect(t.downloads).toEqual([MODEL.url]);
  });

  it('runs once when started twice', async () => {
    const t = rig({ files: [CLI] });
    await Promise.all([t.setup.auto(), t.setup.auto()]);

    expect(t.downloads).toEqual([MODEL.url]);
  });

  it('reports setting up to a view that opens mid-run', async () => {
    let release = () => {};
    const t = rig({ files: [CLI], hold: new Promise<void>((resolve) => (release = resolve)) });
    const running = t.setup.auto();
    await vi.waitFor(() => expect(t.downloads.length).toBe(1));

    expect(await t.setup.readiness()).toBe(DictationState.SettingUp);
    release();
    await running;
  });

  it('stays quiet when brew is missing', async () => {
    const t = rig({ files: [MODEL_PATH], brew: false });
    await t.setup.auto();

    expect(notices(t)).toEqual([]);
    expect(t.last().state).toBe(DictationState.NeedsSetup);
  });

  it('stays quiet when the download fails', async () => {
    const t = rig({ files: [CLI], download: { bytes: 10, sha256: 'nope' } });
    await t.setup.auto();

    expect(notices(t)).toEqual([]);
    expect(t.keptModel()).toBe(false);
  });

  it('explains what is missing on the click after a quiet failure', async () => {
    const t = rig({ files: [MODEL_PATH], brew: false });
    await t.setup.auto();
    await t.setup.ready();

    expect(t.last().notice).toContain('brew install whisper-cpp');
  });

  it('explains a failure that ends after the click joined the run', async () => {
    const t = rig({ files: [MODEL_PATH], brew: false });
    await Promise.all([t.setup.auto(), t.setup.ready()]);

    expect(t.last().notice).toContain('brew install whisper-cpp');
  });

  it('does not run when another window holds the lock', async () => {
    const t = rig({ files: [CLI], locked: true });
    await t.setup.auto();

    expect(t.downloads).toEqual([]);
    expect(notices(t)).toEqual([]);
  });

  it('takes the lock and releases it when the run ends', async () => {
    const t = rig({ files: [CLI] });
    await t.setup.auto();

    expect(t.lock.taken).toBe(1);
    expect(t.lock.released).toBe(1);
  });

  it('releases the lock when the run fails', async () => {
    const t = rig({ files: [CLI], download: { bytes: 10, sha256: 'nope' } });
    await t.setup.auto();

    expect(t.lock.released).toBe(1);
  });

  it('does not download when a click finds another window setting up', async () => {
    const t = rig({ files: [CLI], locked: true });
    await t.setup.ready();

    expect(t.downloads).toEqual([]);
  });
});

describe('Apple speech instead of Whisper', () => {
  it('is ready with no Whisper program and no model when Apple speech works', async () => {
    expect(await rig({ apple: true }).setup.readiness()).toBe(DictationState.Ready);
  });

  it('downloads and installs nothing at startup when Apple speech works', async () => {
    const t = rig({ apple: true });
    await t.setup.auto();

    expect(t.engine.installs).toBe(0);
    expect(t.downloads).toEqual([]);
    expect(t.calls).toEqual([]);
    expect(t.lock.taken).toBe(0);
  });

  it('lets a click through without any setup when Apple speech works', async () => {
    const t = rig({ apple: true });

    expect(await t.setup.ready()).toBe(true);
    expect(t.downloads).toEqual([]);
    expect(t.posted).toEqual([]);
  });

  it('still sets Whisper up when Apple speech is not available', async () => {
    const t = rig({ apple: false, binding: 'installs' });
    await t.setup.auto();

    expect(t.downloads).toEqual([MODEL.url]);
  });
});
