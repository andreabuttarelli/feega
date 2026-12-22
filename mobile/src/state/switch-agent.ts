import type { Provider, TeamAgent } from '../transport/types';
import { ChoiceKind, choicesOf, type Choice } from './new-chat';

type Now = { provider: string; slug: string | null };

const idOf = ({ provider, slug }: Now): string => (slug ? `${ChoiceKind.Team}:${slug}` : `${ChoiceKind.Provider}:${provider}`);

export const switchChoices = (team: TeamAgent[], providers: Provider[], now: Now): Choice[] => choicesOf(team, providers, '').filter((choice) => choice.id !== idOf(now));

export const confirmLine = (name: string): string => `${name} takes over this chat and reads what was said so far.`;
