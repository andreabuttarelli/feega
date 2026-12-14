export type HostFilter = { hostname: string };

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

const sameLoopback = (left: string, right: string) => LOOPBACK.has(left) && LOOPBACK.has(right);

export function hostMatches(hostKey: string, { hostname }: HostFilter): boolean {
  if (!hostKey.startsWith('.')) {
    return hostKey === hostname || sameLoopback(hostKey, hostname);
  }

  const parent = hostKey.slice(1);

  return hostname === parent || hostname.endsWith(hostKey) || sameLoopback(parent, hostname);
}
