import { describe, expect, it } from 'vitest';
import { findCli, findModel, findWhisper, partialOf, transcriberOf, transcriptOf, type WhisperPort } from './whisper';

const json = (rows: { from: number; to: number; text: string }[]) => JSON.stringify({ transcription: rows.map((r) => ({ offsets: { from: r.from, to: r.to }, text: r.text })) });

function rig(files: string[] = ['/opt/homebrew/bin/whisper-cli', '/home/u/.feega/whisper/ggml-small.bin'], output = json([{ from: 500, to: 2500, text: ' make this one bigger' }])) {
  const calls: string[][] = [];
  const removed: string[] = [];
  const port: WhisperPort = {
    home: '/home/u',
    env: {},
    exists: async (path) => files.includes(path),
    list: async () => files.filter((f) => f.startsWith('/home/u/.feega/whisper/')).map((f) => f.split('/').at(-1)!),
    exec: async (command, args) => void calls.push([command, ...args]),
    read: async () => output,
    remove: async (path) => void removed.push(path)
  };

  return { port, calls, removed };
}

describe('the local transcript', () => {
  it('reads timed segments in milliseconds and drops non-speech marks', () => {
    const text = json([{ from: 0, to: 400, text: ' [BLANK_AUDIO]' }, { from: 500, to: 2500, text: ' sposta questo up' }]);

    expect(transcriptOf(text)).toEqual({ text: 'sposta questo up', segments: [{ text: 'sposta questo up', t: 500, d: 2000 }] });
  });

  it('is empty when nothing was said', () => {
    expect(transcriptOf(json([]))).toEqual({ text: '', segments: [] });
  });
});

describe('finding the local recognizer', () => {
  it('needs the whisper program and a multilingual model', async () => {
    expect(await findWhisper(rig().port)).toEqual({ cli: '/opt/homebrew/bin/whisper-cli', model: '/home/u/.feega/whisper/ggml-small.bin' });
  });

  it('skips English-only models', async () => {
    expect(await findWhisper(rig(['/opt/homebrew/bin/whisper-cli', '/home/u/.feega/whisper/ggml-small.en.bin']).port)).toBeNull();
  });

  it('is not there without the program', async () => {
    expect(await findWhisper(rig(['/home/u/.feega/whisper/ggml-small.bin']).port)).toBeNull();
  });
});

describe('transcribing a recording', () => {
  it('detects the language itself, never one chosen for it', async () => {
    const t = rig();
    const result = await transcriberOf(t.port)('/p/.feega/talks/x/audio.caf');
    const whisper = t.calls.find(([command]) => command.endsWith('whisper-cli'))!;

    expect(whisper.slice(whisper.indexOf('-l'), whisper.indexOf('-l') + 2)).toEqual(['-l', 'auto']);
    expect(result).toEqual({ text: 'make this one bigger', segments: [{ text: 'make this one bigger', t: 500, d: 2000 }] });
  });

  it('converts the audio first and cleans up the copies', async () => {
    const t = rig();
    await transcriberOf(t.port)('/p/audio.caf');

    expect(t.calls[0].slice(0, 1)).toEqual(['afconvert']);
    expect(t.removed).toEqual([expect.stringMatching(/^\/p\/audio\.\w+\.wav$/), expect.stringMatching(/^\/p\/audio\.\w+\.json$/)]);
  });

  it('gives null when the recognizer is missing', async () => {
    expect(await transcriberOf(rig([]).port)('/p/audio.caf')).toBeNull();
  });
});

describe('reading the tail of a growing recording', () => {
  it('starts from the offset it is given, in auto language, and returns only the words', async () => {
    const t = rig();
    const text = await partialOf(t.port)('/p/audio.caf', 9000);
    const whisper = t.calls.find(([command]) => command.endsWith('whisper-cli'))!;

    expect(whisper.slice(whisper.indexOf('-ot'), whisper.indexOf('-ot') + 2)).toEqual(['-ot', '9000']);
    expect(whisper).toContain('auto');
    expect(text).toBe('make this one bigger');
  });

  it('reads from the start when there is no offset', async () => {
    const t = rig();
    await partialOf(t.port)('/p/audio.caf', 0);

    expect(t.calls.find(([command]) => command.endsWith('whisper-cli'))).not.toContain('-ot');
  });
});

describe('a partial read and the final one on the same recording', () => {
  it('never delete each other\'s converted copy', async () => {
    const present = new Set<string>();
    const gate: { open: () => void } = { open: () => undefined };
    const held = new Promise<void>((resolve) => (gate.open = resolve));
    let whispers = 0;
    const port: WhisperPort = {
      ...rig().port,
      exec: async (command, args) => {
        if (command === 'afconvert') {
          present.add(args.at(-1)!);
          return;
        }
        const wav = args[args.indexOf('-f') + 1];
        whispers += 1;
        whispers === 1 && (await held);
        if (!present.has(wav)) {
          throw new Error(`missing ${wav}`);
        }
      },
      remove: async (path) => void present.delete(path)
    };

    const partial = partialOf(port)('/p/audio.caf', 0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const final = transcriberOf(port)('/p/audio.caf');
    await final;
    gate.open();

    await expect(partial).resolves.toBe('make this one bigger');
  });
});

describe('finding the program on the PATH', () => {
  const pathRig = (files: string[], PATH: string) => ({ ...rig(files).port, env: { PATH } });

  it('finds whisper-cli in any folder of the PATH', async () => {
    expect(await findCli(pathRig(['/usr/bin/whisper-cli'], '/bin:/usr/bin'))).toBe('/usr/bin/whisper-cli');
  });

  it('finds the Windows executable', async () => {
    expect(await findCli(pathRig(['/tools/whisper-cli.exe'], '/tools'))).toBe('/tools/whisper-cli.exe');
  });

  it('is null when it is nowhere', async () => {
    expect(await findCli(pathRig([], '/bin'))).toBeNull();
  });
});

describe('choosing among several models', () => {
  const dir = '/home/u/.feega/whisper';
  const among = (...names: string[]) => findModel(rig(names.map((name) => `${dir}/${name}`)).port);

  it('prefers the more capable one, so languages are detected well', async () => {
    expect(await among('ggml-base.bin', 'ggml-small.bin', 'ggml-tiny.bin')).toBe(`${dir}/ggml-small.bin`);
    expect(await among('ggml-small.bin', 'ggml-medium.bin')).toBe(`${dir}/ggml-medium.bin`);
  });
});
