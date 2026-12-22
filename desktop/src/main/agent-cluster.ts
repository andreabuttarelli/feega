import type { Session } from 'electron';

const HEADER = 'Origin-Agent-Cluster';
const REQUESTED = ['?1'];
export const LOOPBACK_URLS = ['http://127.0.0.1:*/*'];

type Headers = Record<string, string[]>;

export function withAgentCluster(headers: Headers): Headers {
  const others = Object.entries(headers).filter(([name]) => name.toLowerCase() !== HEADER.toLowerCase());

  return { ...Object.fromEntries(others), [HEADER]: REQUESTED };
}

export function keepOriginsApart(session: Session) {
  session.webRequest.onHeadersReceived({ urls: LOOPBACK_URLS }, (details, done) => done({ responseHeaders: withAgentCluster(details.responseHeaders ?? {}) }));
}
