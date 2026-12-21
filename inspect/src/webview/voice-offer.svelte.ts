import { ToView, type ViewMessage, type VoiceDownload } from '../messages';

export const voiceOffer = $state<{ downloads: VoiceDownload[] }>({ downloads: [] });

export function voiceOfferHeard(message: ViewMessage) {
  if (message.kind === ToView.VoiceOffer) {
    voiceOffer.downloads = message.downloads;
  }
}

export const closeVoiceOffer = () => (voiceOffer.downloads = []);
