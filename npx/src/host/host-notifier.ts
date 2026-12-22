import { HostAction, PROOF_HEADER, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import { NotifyOutcome, type Outgoing } from '../../../inspect/src/host/notify/notify-host';

const TOO_MANY = 429;

export type HostNotifier = { id: string; privateKey: string; web: string; send: typeof fetch; now: () => number };

const OUTCOMES: readonly string[] = [NotifyOutcome.Sent, NotifyOutcome.NotConnected, NotifyOutcome.Limited];

export const hostNotifier = ({ id, privateKey, web, send, now }: HostNotifier) => async (message: Outgoing): Promise<NotifyOutcome> => {
  try {
    const proof = await proofHeader(privateKey, id, HostAction.Notify, now());
    const response = await send(`${web.replace(/\/+$/, '')}/api/v1/hosts/${id}/notify`, { method: 'POST', headers: { 'content-type': 'application/json', [PROOF_HEADER]: proof }, body: JSON.stringify(message) });
    if (response.status === TOO_MANY) {
      return NotifyOutcome.Limited;
    }

    const body = (await response.json().catch(() => ({}))) as { outcome?: string };

    return response.ok && OUTCOMES.includes(body.outcome ?? '') ? (body.outcome as NotifyOutcome) : NotifyOutcome.Unreachable;
  } catch {
    return NotifyOutcome.Unreachable;
  }
};
