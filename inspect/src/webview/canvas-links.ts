import { LINKS, LOCAL_ORIGIN } from '../messages';

export function cardLinks(event: MessageEvent, cards: Window[]): string[] | null {
  const local = LOCAL_ORIGIN.test(event.origin);
  const fromCard = cards.some((win) => win === event.source);
  if (!local || !fromCard || event.data?.type !== LINKS) {
    return null;
  }

  return event.data.paths ?? [];
}
