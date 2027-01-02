import { NEW_CHAT, givenName, voiceOfCard, type Speaker } from '../state/speaker';
import type { Choice } from '../state/new-chat';
import type { Thread } from '../transport/types';
import { usePhone } from './use-phone';
import { useLeg } from '../transport/trail-book';
import { recallVoice, useTeam } from './use-team';

export function useChatSpeaker(id: string, info: Thread | null, target: Choice | null): Speaker | undefined {
  const phone = usePhone();
  const { speak } = useTeam();
  const leg = useLeg(id);
  const known = info ?? recallVoice(leg.chat);
  const picked = target?.target.slug ? { agent: target.target.provider, slug: target.target.slug } : null;
  const voice = known ?? picked;

  return phone ? (voice ? speak(voice) : NEW_CHAT) : undefined;
}

export function useCardSpeaker(agent: string, chat: string | null): Speaker {
  const { roster, speak } = useTeam();
  const leg = useLeg(chat ?? '');

  return speak(voiceOfCard({ agent }, (chat && recallVoice(leg.chat)) || undefined, roster));
}

export const speakerNameOf = (speaker: Speaker, agent: string): string => givenName(speaker) ?? (agent || speaker.name);
