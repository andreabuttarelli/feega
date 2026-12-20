import type { RemotePorts } from './remote-ports';

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;

export const realRemoteHttp: RemotePorts['http'] = async ({ url, method, headers, body }) => {
  const response = await fetch(url, { method, headers: { accept: 'application/json', ...headers }, body, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error' });
  const text = await response.text();

  return { status: response.status, text: text.slice(0, MAX_BYTES) };
};
