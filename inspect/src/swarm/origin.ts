const noExternalOrigins = (): string[] => [];

export function allowedOrigin(url: string, current: string, external: () => string[] = noExternalOrigins): boolean {
  let target: URL;
  try {
    target = new URL(url, current);
  } catch {
    return false;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return false;
  }

  return target.origin === new URL(current).origin || external().includes(target.origin);
}
