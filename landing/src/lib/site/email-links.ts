import { APP_URL } from './links';

export const SEND_LINKS_URL = `${APP_URL}/api/v1/download/send-links`;

export enum LinksStatus {
  Idle = 'idle',
  Sending = 'sending',
  Sent = 'sent',
  Failed = 'failed'
}

export type LinksRequest = { email: string; updates: boolean };

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

export async function requestLinks(body: LinksRequest, fetcher: Fetcher = fetch): Promise<LinksStatus> {
  try {
    const res = await fetcher(SEND_LINKS_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return res.ok ? LinksStatus.Sent : LinksStatus.Failed;
  } catch {
    return LinksStatus.Failed;
  }
}
