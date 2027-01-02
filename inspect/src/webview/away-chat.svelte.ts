import type { AwayAsk } from './away-ask';
import { PlaceRowKind, PlaceWhere, type PlaceChoice, type PlaceComputer, type PlaceRow } from './chat-place';
import type { OpenAnswer } from './home/home-bridge';

const NO_ANSWER = 'That computer did not answer. Try again.';

export type AwayBridge = { computers?: () => Promise<PlaceComputer[] | null>; send?: (ask: AwayAsk) => Promise<OpenAnswer | null> };

export class AwayChat {
  choice = $state<PlaceChoice | null>(null);
  computers = $state<PlaceComputer[]>([]);
  note = $state<string | null>(null);
  sending = $state(false);

  constructor(private bridge: () => AwayBridge | undefined) {}

  load = async (): Promise<void> => {
    const found = await this.bridge()
      ?.computers?.()
      .catch(() => null);
    if (found) {
      this.computers = found;
    }
  };

  takes = (row: PlaceRow): boolean => {
    const there = (row.kind === PlaceRowKind.Free || row.kind === PlaceRowKind.Project) && row.where === PlaceWhere.Other;
    this.note = null;
    this.choice = there ? { where: PlaceWhere.Other, computer: row.computer, ...(row.kind === PlaceRowKind.Project && { key: row.key, name: row.name }) } : null;

    return there;
  };

  send = async (ask: Omit<AwayAsk, 'computer' | 'project'>): Promise<boolean> => {
    const choice = this.choice;
    const send = this.bridge()?.send;
    if (!choice?.computer || !send || this.sending) {
      return false;
    }
    this.sending = true;
    this.note = null;
    const answer = await send({ ...ask, computer: choice.computer, project: choice.key ?? null }).catch(() => null);
    this.sending = false;
    if (!answer?.ok) {
      this.note = answer?.reason ?? NO_ANSWER;

      return false;
    }
    this.choice = null;

    return true;
  };
}
