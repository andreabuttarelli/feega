import type { AccountState } from '../messages';
import type { Pairing } from './rail-phone';

export type PanelLive = { pairing: Pairing | null; account: AccountState; onpair: () => void; onsignin: () => void; summon?: number; bare?: boolean; onopen?: () => void };

export function livePanel(start: PanelLive): PanelLive {
  const live = $state(start);

  return live;
}
