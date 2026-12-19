import { describe, expect, it } from 'vitest';
import { Engine, EngineFailure, FailureKind, enginesFor, transcribeIn, type Runners } from './engine-order';

const said = { text: 'make it bigger', segments: [] };

const runners = (behaviour: Partial<Record<Engine, 'says' | FailureKind>>) => {
  const tried: Engine[] = [];
  const run = (engine: Engine) => async () => {
    tried.push(engine);
    const what = behaviour[engine];
    if (what === 'says') {
      return said;
    }
    if (what === undefined) {
      return null;
    }
    throw new EngineFailure(what, `${engine} ${what}`);
  };
  const all: Runners = { [Engine.Apple]: run(Engine.Apple), [Engine.Cloud]: run(Engine.Cloud), [Engine.Whisper]: run(Engine.Whisper) };

  return { all, tried };
};

const AUDIO = '/p/audio.caf';

describe('which engines are tried, in order', () => {
  it('Apple first on a Mac, then the cloud when configured, then local Whisper', () => {
    expect(enginesFor({ platform: 'darwin', cloud: true })).toEqual([Engine.Apple, Engine.Cloud, Engine.Whisper]);
  });

  it('never lists the cloud without a configured provider', () => {
    expect(enginesFor({ platform: 'darwin', cloud: false })).toEqual([Engine.Apple, Engine.Whisper]);
  });

  it('skips Apple off macOS', () => {
    expect(enginesFor({ platform: 'linux', cloud: true })).toEqual([Engine.Cloud, Engine.Whisper]);
  });
});

describe('falling back between engines', () => {
  const order = [Engine.Apple, Engine.Cloud, Engine.Whisper];

  it('stops at the first engine that hears words', async () => {
    const t = runners({ [Engine.Apple]: 'says' });

    expect(await transcribeIn(order, t.all, AUDIO)).toEqual(said);
    expect(t.tried).toEqual([Engine.Apple]);
  });

  it('falls to the next engine on a service failure', async () => {
    const t = runners({ [Engine.Apple]: FailureKind.Service, [Engine.Cloud]: 'says' });

    expect(await transcribeIn(order, t.all, AUDIO)).toEqual(said);
    expect(t.tried).toEqual([Engine.Apple, Engine.Cloud]);
  });

  it('never moves the audio on after a permission problem', async () => {
    const t = runners({ [Engine.Apple]: FailureKind.Permission, [Engine.Cloud]: 'says' });

    await expect(transcribeIn(order, t.all, AUDIO)).rejects.toMatchObject({ kind: FailureKind.Permission });
    expect(t.tried).toEqual([Engine.Apple]);
  });

  it('is null when every engine has nothing to offer', async () => {
    expect(await transcribeIn(order, runners({}).all, AUDIO)).toBeNull();
  });

  it('reports the last failure when all of them failed', async () => {
    const t = runners({ [Engine.Apple]: FailureKind.Service, [Engine.Whisper]: FailureKind.Service });

    await expect(transcribeIn([Engine.Apple, Engine.Whisper], t.all, AUDIO)).rejects.toThrow('whisper service');
  });
});
