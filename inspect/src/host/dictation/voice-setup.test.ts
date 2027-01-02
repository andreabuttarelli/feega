import { describe, expect, it, vi } from 'vitest';
import { DictationState, ToView, type ViewMessage } from '../../messages';
import { voiceSetup, type SetupPort } from './voice-setup';
import type { VoiceDownload } from '../../messages';

const HOME = '/home/u';
const MODEL_DIR = `${HOME}/.feega/whisper`;
const MODEL = { url: 'https://models.test/ggml-base.bin', file: 'ggml-base.bin', bytes: 1000, sha256: 'abc' };
const CLI = '/opt/homebrew/bin/whisper-cli';
const BREW = '/opt/homebrew/bin/brew';
const MODEL_PATH = `${MODEL_DIR}/ggml-base.bin`;

type Options = { platform?: NodeJS.Platform; files?: string[]; binding?: 'present' | 'installs' | 'fails'; brew?: boolean; download?: { bytes: number; sha256: string }; installs?: boolean; consent?: boolean; locked?: boolean; hold?: Promise<void>; apple?: boolean };

function rig(options: Options = {}) {
  const { platform = 'darwin', files = [], binding = 'fails', brew = true, download = { bytes: MODEL.bytes, sha256: MODEL.sha256 }, installs = true, consent = true, locked = false, hold, apple = false } = options;
  const lock = { held: locked, taken: 0, released: 0 };
  const engine = { loadable: binding === 'present', installs: 0 };
  const present = new Set(files);
  const posted: ViewMessage[] = [];
  const calls: string[][] = [];
  const downloads: string[] = [];
  const offers: VoiceDownload[][] = [];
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
    offer: (downloads) => void offers.push(downloads),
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
    engineSource: { what: 'npm packages @fugood/whisper.node', bytes: 5_000_000 },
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

  const raw = voiceSetup(port);
  const setup = {
    ...raw,
    ready: async () => {
      const ready = await raw.ready();
      if (ready || !consent || offers.length === 0) {
        return ready;
      }
      await raw.accept();

      return false;
    }
  };

  return { setup, raw, offers, posted, calls, engine, downloads, lock, states, percents, last, keptModel };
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

describe('the download that needs a yes', () => {
  const notices = (t: ReturnType<typeof rig>) => t.posted.flatMap((m) => (m.kind === ToView.Dictation && m.notice ? [m.notice] : []));

  it('offers the model before it downloads anything, naming what, where and how big', async () => {
    const t = rig({ files: [CLI] });

    expect(await t.raw.ready()).toBe(false);

    expect(t.offers).toEqual([[{ what: 'Whisper model', source: 'models.test', bytes: MODEL.bytes }]]);
    expect(t.downloads).toEqual([]);
    expect(t.lock.taken).toBe(0);
  });

  it('offers the npm packages when the engine is missing', async () => {
    const t = rig({ files: [MODEL_PATH], platform: 'linux', binding: 'installs' });
    await t.raw.ready();

    expect(t.offers).toEqual([[{ what: 'Voice engine', source: 'npm packages @fugood/whisper.node', bytes: 5_000_000 }]]);
  });

  it('names Homebrew as the fallback on a Mac', async () => {
    const t = rig({ files: [MODEL_PATH] });
    await t.raw.ready();

    expect(t.offers[0][0].source).toContain('Homebrew');
  });

  it('downloads once the user accepts, and is ready after', async () => {
    const t = rig({ files: [CLI] });
    await t.raw.ready();

    await t.raw.accept();

    expect(t.downloads).toEqual([MODEL.url]);
    expect(await t.raw.ready()).toBe(true);
  });

  it('downloads nothing and takes no lock while the card is not answered', async () => {
    const t = rig({ files: [CLI], consent: false });

    expect(await t.setup.ready()).toBe(false);
    expect(t.downloads).toEqual([]);
    expect(t.calls).toEqual([]);
    expect(t.engine.installs).toBe(0);
    expect(t.lock.taken).toBe(0);
  });

  it('does not ask when voice is ready', async () => {
    const t = rig({ files: READY_FILES });
    await t.setup.ready();

    expect(t.offers).toEqual([]);
  });

  it('never downloads just because the view asked how the button looks', async () => {
    const t = rig({ files: [CLI] });
    await t.setup.readiness();

    expect(t.offers).toEqual([]);
    expect(t.downloads).toEqual([]);
  });

  it('runs once when Talk is clicked twice at the same time', async () => {
    const t = rig({ files: [CLI] });
    await Promise.all([t.setup.ready(), t.setup.ready()]);

    expect(t.downloads).toEqual([MODEL.url]);
  });

  it('reports setting up to a view that opens mid-run', async () => {
    let release = () => {};
    const t = rig({ files: [CLI], hold: new Promise<void>((resolve) => (release = resolve)) });
    const running = t.setup.ready();
    await vi.waitFor(() => expect(t.downloads.length).toBe(1));

    expect(await t.setup.readiness()).toBe(DictationState.SettingUp);
    release();
    await running;
  });

  it('explains what is missing when brew is missing', async () => {
    const t = rig({ files: [MODEL_PATH], brew: false });
    await t.setup.ready();

    expect(notices(t).join(' ')).toContain('brew install whisper-cpp');
  });

  it('takes the lock and releases it when the run ends or fails', async () => {
    const ok = rig({ files: [CLI] });
    await ok.setup.ready();
    const failed = rig({ files: [CLI], download: { bytes: 10, sha256: 'nope' } });
    await failed.setup.ready();

    expect([ok.lock.taken, ok.lock.released, failed.lock.taken, failed.lock.released]).toEqual([1, 1, 1, 1]);
    expect(failed.keptModel()).toBe(false);
  });

  it('does not download when another window is setting up', async () => {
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
    await t.setup.ready();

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
    await t.setup.ready();

    expect(t.downloads).toEqual([MODEL.url]);
  });
});

describe('blood-stt setup through the offer', () => {
  const BLOOD_BUILD = { what: 'blood-stt speech engine', url: 'https://github.com/forktheseguys/blood-stt/releases/download/v0.1.2/blood-stt-mac-arm64.tar.gz', file: 'blood-stt-mac-arm64.tar.gz', bytes: 916373, sha256: 'bin-sha' };
  const BLOOD_MODEL_LIST = [
    { what: 'TinyASR speech model', url: 'https://huggingface.co/m/en-es-it-pt.tzf.gz', file: 'en-es-it-pt.tzf.gz', bytes: 3200, sha256: 'm1' },
    { what: 'Voice activity detector', url: 'https://huggingface.co/m/silero_vad.onnx.gz', file: 'silero_vad.onnx.gz', bytes: 1900, sha256: 'm2' },
    { what: 'Language detector', url: 'https://huggingface.co/m/tinylid.bin.gz', file: 'tinylid.bin.gz', bytes: 3800, sha256: 'm3' }
  ];

  type BloodRigOptions = {
    platform?: NodeJS.Platform;
    apple?: boolean;
    binaryReady?: boolean;
    presentModels?: string[];
    badHashFor?: string;
    badSizeFor?: string;
    unpackSucceeds?: boolean;
    micReady?: boolean;
    micInstalls?: boolean;
    extraModels?: typeof BLOOD_MODEL_LIST;
  };

  function bloodRig(options: BloodRigOptions = {}) {
    const {
      platform = 'darwin',
      apple = true,
      binaryReady = false,
      presentModels = [],
      badHashFor,
      badSizeFor,
      unpackSucceeds = true,
      micReady = true,
      micInstalls = true,
      extraModels = []
    } = options;
    let hasBin = binaryReady;
    let hasMic = micReady;
    const present = new Set(presentModels.map((file) => `${HOME}/.feega/blood-stt/models/${file}`));
    const downloads: string[] = [];
    const offers: VoiceDownload[][] = [];
    const posted: ViewMessage[] = [];
    const unpacked: string[] = [];
    const expected = new Map([BLOOD_BUILD, ...BLOOD_MODEL_LIST, ...extraModels].map((item) => [item.url, item]));

    const port: SetupPort = {
      platform,
      whisper: {
        home: HOME,
        env: {},
        exists: async (path) => present.has(path),
        list: async () => [],
        exec: async () => undefined,
        read: async () => '',
        remove: async (path) => void present.delete(path)
      },
      apple: async () => apple,
      offer: (list) => void offers.push(list),
      lock: { take: async () => true, release: async () => undefined },
      model: MODEL,
      engineSource: { what: 'npm packages @fugood/whisper.node', bytes: 5_000_000 },
      binding: { ready: async () => false, install: async () => false },
      brewPath: async () => null,
      exec: async () => undefined,
      download: async (url, to, onBytes) => {
        downloads.push(url);
        const spec = expected.get(url)!;
        onBytes(spec.bytes);
        present.add(to);

        return {
          bytes: badSizeFor === spec.file ? spec.bytes - 1 : spec.bytes,
          sha256: badHashFor === spec.file ? 'wrong-hash' : spec.sha256
        };
      },
      place: async (from, to) => {
        present.delete(from);
        present.add(to);
      },
      post: (message) => void posted.push(message),
      blood: {
        build: BLOOD_BUILD,
        models: BLOOD_MODEL_LIST,
        binaryReady: async () => hasBin,
        modelReady: async (file) => present.has(`${HOME}/.feega/blood-stt/models/${file}`),
        archivePath: () => `${HOME}/.feega/blood-stt/${BLOOD_BUILD.file}`,
        modelPath: (file) => `${HOME}/.feega/blood-stt/models/${file}`,
        unpack: async (archive) => {
          unpacked.push(archive);
          if (unpackSucceeds) {
            hasBin = true;
          }

          return unpackSucceeds;
        },
        ...(platform === 'darwin'
          ? {}
          : {
              mic: {
                ready: async () => hasMic,
                install: async () => {
                  hasMic = micInstalls;

                  return micInstalls;
                },
                source: { what: 'npm package node-web-audio-api', bytes: 46_800_000 }
              }
            })
      }
    };

    const setup = voiceSetup(port);
    const last = () => posted.at(-1) as Extract<ViewMessage, { kind: ToView.Dictation }>;

    return { setup, downloads, offers, posted, unpacked, present, last };
  }

  it('stays ready on a Mac with Apple speech, offers once on first press, and uses Apple after decline', async () => {
    const t = bloodRig({ apple: true });

    expect(await t.setup.readiness()).toBe(DictationState.Ready);
    expect(await t.setup.ready()).toBe(false);
    expect(t.downloads).toEqual([]);
    expect(t.offers).toEqual([[
      { what: 'blood-stt speech engine', source: 'github.com', bytes: BLOOD_BUILD.bytes },
      { what: 'TinyASR speech model', source: 'huggingface.co', bytes: 3200 },
      { what: 'Voice activity detector', source: 'huggingface.co', bytes: 1900 },
      { what: 'Language detector', source: 'huggingface.co', bytes: 3800 }
    ]]);

    t.setup.decline();

    expect(await t.setup.readiness()).toBe(DictationState.Ready);
    expect(await t.setup.ready()).toBe(true);
    expect(t.downloads).toEqual([]);
    expect(t.offers).toHaveLength(1);
  });

  it('needs setup when Apple speech does not work, even after decline', async () => {
    const t = bloodRig({ apple: false });

    expect(await t.setup.readiness()).toBe(DictationState.NeedsSetup);
    expect(await t.setup.ready()).toBe(false);
    t.setup.decline();
    expect(await t.setup.readiness()).toBe(DictationState.NeedsSetup);
    expect(await t.setup.ready()).toBe(false);
    expect(t.offers).toHaveLength(2);
  });

  it('downloads and verifies binary and models only after the user accepts', async () => {
    const t = bloodRig({ apple: false });
    await t.setup.ready();
    expect(t.downloads).toEqual([]);

    await t.setup.accept();

    expect(t.downloads).toEqual([BLOOD_BUILD.url, ...BLOOD_MODEL_LIST.map((m) => m.url)]);
    expect(t.unpacked).toHaveLength(1);
    expect(await t.setup.readiness()).toBe(DictationState.Ready);
    expect(await t.setup.ready()).toBe(true);
  });

  it('refuses a binary with the wrong sha256 and unpacks nothing', async () => {
    const t = bloodRig({ apple: false, badHashFor: BLOOD_BUILD.file });
    await t.setup.ready();
    await t.setup.accept();

    expect(t.unpacked).toEqual([]);
    expect(t.last().state).toBe(DictationState.NeedsSetup);
    expect(await t.setup.readiness()).toBe(DictationState.NeedsSetup);
  });

  it('refuses a model with the wrong byte size and keeps no partial file', async () => {
    const t = bloodRig({ apple: false, binaryReady: true, badSizeFor: 'tinylid.bin.gz' });
    await t.setup.ready();
    await t.setup.accept();

    expect(t.last().state).toBe(DictationState.NeedsSetup);
    expect([...t.present].some((path) => path.includes('tinylid'))).toBe(false);
  });

  it('offers and installs the microphone package on Linux alongside blood-stt', async () => {
    const t = bloodRig({ platform: 'linux', apple: false, micReady: false });
    await t.setup.ready();

    expect(t.offers[0].at(-1)).toEqual({ what: 'Microphone capture', source: 'npm package node-web-audio-api', bytes: 46_800_000 });

    await t.setup.accept();

    expect(await t.setup.readiness()).toBe(DictationState.Ready);
  });

  it('offers a missing language pack and downloads only that pack after accept', async () => {
    const FR_DE = {
      what: 'French and German speech',
      url: 'https://huggingface.co/m/fr-de.tzf.gz',
      file: 'fr-de.tzf.gz',
      bytes: 32_274_593,
      sha256: 'fr-sha'
    };
    const t = bloodRig({
      binaryReady: true,
      presentModels: BLOOD_MODEL_LIST.map((m) => m.file),
      extraModels: [FR_DE]
    });

    await t.setup.offerPack(FR_DE);
    expect(t.downloads).toEqual([]);
    expect(t.offers).toEqual([[{ what: 'French and German speech', source: 'huggingface.co', bytes: 32_274_593 }]]);

    await t.setup.accept();
    expect(t.downloads).toEqual([FR_DE.url]);
    expect(t.present.has(`${HOME}/.feega/blood-stt/models/fr-de.tzf.gz`)).toBe(true);
  });

  it('remembers a declined extra pack for the session and stops re-offering it', async () => {
    const FR_DE = {
      what: 'French and German speech',
      url: 'https://huggingface.co/m/fr-de.tzf.gz',
      file: 'fr-de.tzf.gz',
      bytes: 32_274_593,
      sha256: 'fr-sha'
    };
    const t = bloodRig({
      binaryReady: true,
      presentModels: BLOOD_MODEL_LIST.map((m) => m.file),
      extraModels: [FR_DE]
    });

    await t.setup.offerPack(FR_DE);
    expect(t.offers).toHaveLength(1);
    t.setup.decline();
    await t.setup.offerPack(FR_DE);
    expect(t.offers).toHaveLength(1);
    expect(t.downloads).toEqual([]);
  });
});
