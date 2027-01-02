import { ToView, type ViewMessage, type VoiceDownload } from '../messages';

export const voiceOffer = $state<{ downloads: VoiceDownload[]; owner: symbol | null }>({ downloads: [], owner: null });

export function claimVoiceOffer(owner: symbol) {
  voiceOffer.owner = owner;
}

export function voiceOfferHeard(message: ViewMessage) {
  if (message.kind === ToView.VoiceOffer) {
    voiceOffer.downloads = message.downloads;
  }
}

export function closeVoiceOffer() {
  voiceOffer.downloads = [];
  voiceOffer.owner = null;
}
