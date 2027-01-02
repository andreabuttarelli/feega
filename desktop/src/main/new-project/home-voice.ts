import { voiceEngine } from '../../../../inspect/src/host/dictation/voice-engine';
import { ToHost, type ViewMessage } from '../../../../inspect/src/messages';
import type { VoiceAsk } from '../../../../inspect/src/webview/home/home-bridge';
import { Channel } from '../types';

type Handle = (channel: Channel, handler: (event: unknown, ...args: never[]) => unknown) => void;

type Engine = {
  voice: Pick<ReturnType<typeof voiceEngine>['voice'], 'probe' | 'start' | 'stop'>;
  setup: { ready: () => Promise<boolean>; accept: () => unknown; decline: () => unknown };
};

export type HomeVoiceDeps = { engine: (post: (message: ViewMessage) => void) => Engine; say: (message: ViewMessage, from: unknown) => void };

export function homeVoice(handle: Handle, { engine, say }: HomeVoiceDeps) {
  let from: unknown;
  let running: Engine | null = null;
  const now = () => (running ??= engine((message) => say(message, from)));

  const ANSWERS: Record<VoiceAsk, () => unknown> = {
    [ToHost.DictateProbe]: () => now().voice.probe(),
    [ToHost.DictateStart]: async () => (await now().setup.ready()) && now().voice.start(),
    [ToHost.DictateStop]: () => running?.voice.stop(),
    [ToHost.VoiceAccept]: () => now().setup.accept(),
    [ToHost.VoiceDecline]: () => now().setup.decline()
  };

  handle(Channel.HomeVoice, async (event, kind: VoiceAsk) => {
    from = event;
    await ANSWERS[kind]?.();
  });
}
