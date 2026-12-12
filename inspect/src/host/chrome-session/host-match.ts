export type HostFilter = { hostname: string };

export function hostMatches(hostKey: string, { hostname }: HostFilter): boolean {
  if (!hostKey.startsWith('.')) {
    return hostKey === hostname;
  }

  return hostname === hostKey.slice(1) || hostname.endsWith(hostKey);
}
