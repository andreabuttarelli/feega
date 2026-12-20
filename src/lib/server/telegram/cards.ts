import type { ProposalCard } from '../../../../packages/host-client/src';
import type { Keyboard } from './bot-api';
import { callbackData, Intent } from './router';

export const cardText = (card: ProposalCard): string => `${card.project}: ${card.line}${card.route ? `\n${card.route}` : ''}`;

export const proposalKeyboard = (card: ProposalCard): Keyboard => [[{ text: 'apply', data: callbackData(Intent.Apply, card.id) }, { text: 'skip', data: callbackData(Intent.Skip, card.id) }]];
