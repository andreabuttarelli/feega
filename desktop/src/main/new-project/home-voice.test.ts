import { expect, it, vi } from 'vitest';
import { ToHost } from '../../../../inspect/src/messages';
import type { Channel } from '../types';
import { homeVoice } from './home-voice';

it('dictates from the home, and answers the window that asked', async () => {
  const voice = { probe: vi.fn(async () => undefined), start: vi.fn(async () => undefined), stop: vi.fn() };
  const setup = { ready: vi.fn(async () => true), accept: vi.fn(async () => undefined), decline: vi.fn() };
  const say = vi.fn();
  let post: (message: never) => void = () => undefined;
  let ask: (from: unknown, kind: ToHost) => unknown = () => undefined;
  homeVoice((_channel: Channel, handler) => void (ask = handler as typeof ask), { say, engine: (heard) => ((post = heard as typeof post), { voice, setup }) });

  await ask('window', ToHost.DictateProbe);
  await ask('window', ToHost.DictateStart);
  post({ kind: 'dictation' } as never);
  expect(voice.probe).toHaveBeenCalledOnce();
  expect(voice.start).toHaveBeenCalledOnce();
  expect(say).toHaveBeenCalledWith({ kind: 'dictation' }, 'window');

  await ask('window', ToHost.DictateStop);
  expect(voice.stop).toHaveBeenCalledOnce();

  await ask('window', ToHost.VoiceDecline);
  expect(setup.decline).toHaveBeenCalledOnce();

  setup.ready.mockResolvedValue(false);
  await ask('window', ToHost.DictateStart);
  expect(voice.start).toHaveBeenCalledOnce();
});
