import { ToHost, type HostMessage } from '../../messages';
import type { HomeBridge, VoiceAsk } from './home-bridge';

const ASKS = new Set<ToHost>([ToHost.DictateProbe, ToHost.DictateStart, ToHost.DictateStop, ToHost.VoiceAccept, ToHost.VoiceDecline]);

const isVoice = (message: HostMessage): message is HostMessage & { kind: VoiceAsk } => ASKS.has(message.kind);

export function homeDictation(bridge: Pick<HomeBridge, 'voice'> | undefined, atHome: () => boolean) {
  let recording = false;

  return (message: HostMessage): boolean => {
    if (!bridge || !isVoice(message) || (!atHome() && !(recording && message.kind === ToHost.DictateStop))) {
      return false;
    }
    recording = message.kind === ToHost.DictateStart || (recording && message.kind !== ToHost.DictateStop);
    bridge.voice(message.kind);

    return true;
  };
}
