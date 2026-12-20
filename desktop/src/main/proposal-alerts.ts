import { listProposals } from '../../../inspect/src/host/proposals/proposal-store';
import { loadNotified, markNotified, toAnnounce } from '../../../inspect/src/host/wake/announce';
import { loadSettings } from './wake-data';

export type ProposalAlertHost = {
  enabled: () => boolean;
  notify: (text: string, click: () => void) => void;
  open: (dir: string, id: string) => void;
};

export function proposalAlerts(host: ProposalAlertHost) {
  async function pass(dir: string): Promise<void> {
    const fresh = toAnnounce(await listProposals(dir), await loadNotified(dir));
    if (!fresh.length) {
      return;
    }
    await markNotified(dir, fresh.map((p) => p.id));
    if (!host.enabled()) {
      return;
    }
    const auto = (await loadSettings(dir)).autoOpen;

    for (const proposal of fresh) {
      if (auto) {
        host.open(dir, proposal.id);
        continue;
      }
      host.notify(`${proposal.agent}: ${proposal.line}`, () => host.open(dir, proposal.id));
    }
  }

  return async (dirs: string[]): Promise<void> => {
    for (const dir of dirs) {
      await pass(dir);
    }
  };
}
