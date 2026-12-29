import { FEEGO, voiceOfCard, type Speaker } from '../state/speaker';
import type { Choice } from '../state/new-chat';
import type { Thread } from '../transport/types';
import { usePhone } from './use-phone';
import { recallVoice, useTeam } from './use-team';

export function useChatSpeaker(id: string, info: Thread | null, target: Choice | null): Speaker | undefined {
  const phone = usePhone();
  const { speak } = useTeam();
  const known = info ?? recallVoice(id);
  const picked = target?.target.slug ? { agent: target.target.provider, slug: target.target.slug } : null;
  const voice = known ?? picked;

  return phone ? (voice ? speak(voice) : FEEGO) : undefined;
}

export function useCardSpeaker(agent: string, chat: string | null): Speaker | undefined {
  const phone = usePhone();
  const { roster, speak } = useTeam();

  return phone ? speak(voiceOfCard({ agent }, (chat && recallVoice(chat)) || undefined, roster)) : undefined;
}
