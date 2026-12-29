import { relayLinkOf, type Api, type SocketTarget } from '../transport/relay';
import { SERVING, STATUS_PATH, call } from './open';

const TICKET_PATH = '/api/v1/mobile/chat';
const NOT_ENTERED = 'Could not open the chat. Try again.';
const OK = 200;

export class Asleep extends Error {}

export async function cloudTarget(api: Api, projectId: string): Promise<SocketTarget> {
  const status = await call(api, 'GET', `${STATUS_PATH}?project=${encodeURIComponent(projectId)}`);
  const state = String(status?.body.state ?? '');
  const sid = status?.body.sid;
  if (!SERVING.has(state) || typeof sid !== 'string' || !sid) {
    throw new Asleep();
  }

  const ticket = await call(api, 'POST', TICKET_PATH, { sid });
  if (ticket?.status !== OK || typeof ticket.body.url !== 'string') {
    throw new Error(typeof ticket?.body.error === 'string' ? ticket.body.error : NOT_ENTERED);
  }

  return { ...(await relayLinkOf(ticket.body.url, api.send)), acks: true };
}
