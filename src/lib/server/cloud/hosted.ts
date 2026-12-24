import { visitorOrigin } from './hosts';
import { RelayView, relayViewOf } from './relay-probe';
import type { RelayKey } from './token';

export type FirstAnswering = (sids: string[]) => Promise<string | null>;

const GONE: ReadonlySet<RelayView> = new Set([RelayView.Closed, RelayView.HostMissing]);

export const viewOfHost = (secret: RelayKey, sid: string): Promise<RelayView> => relayViewOf({ sid, origin: visitorOrigin(sid), secret, now: new Date(), fetch });

export const hostIsGone = async (secret: RelayKey, sid: string): Promise<boolean> => GONE.has(await viewOfHost(secret, sid));

export const firstAnswering =
  (secret: RelayKey): FirstAnswering =>
  async (sids) => {
    const views = await Promise.all(sids.map((sid) => viewOfHost(secret, sid)));

    return sids.find((_sid, index) => views[index] === RelayView.Answering) ?? null;
  };
