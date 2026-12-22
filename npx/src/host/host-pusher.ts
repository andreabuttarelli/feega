import { HostAction, PROOF_HEADER, proofHeader } from '../../../packages/share-protocol/src/host-proof';
import type { PushEvent } from '../../../packages/share-protocol/src/push';
import { PhoneOutcome } from '../../../inspect/src/host/push/phone-push';

const TOO_MANY = 429;
const KNOWN_OUTCOMES: readonly string[] = Object.values(PhoneOutcome);

export type HostPusher = { id: string; privateKey: string; web: string; send: typeof fetch; now: () => number };

export const hostPusher = ({ id, privateKey, web, send, now }: HostPusher) => async (events: PushEvent[]): Promise<PhoneOutcome> => {
  try {
    const proof = await proofHeader(privateKey, id, HostAction.Push, now());
    const response = await send(`${web.replace(/\/+$/, '')}/api/v1/hosts/${id}/push`, { method: 'POST', headers: { 'content-type': 'application/json', [PROOF_HEADER]: proof }, body: JSON.stringify({ events }) });
    const body = (await response.json().catch(() => ({}))) as { outcome?: string };

    return (response.ok || response.status === TOO_MANY) && KNOWN_OUTCOMES.includes(body.outcome ?? '') ? (body.outcome as PhoneOutcome) : PhoneOutcome.Unavailable;
  } catch {
    return PhoneOutcome.Unavailable;
  }
};
