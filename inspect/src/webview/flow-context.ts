export enum Context {
  Open = 'open',
  SignedOut = 'signed-out',
  SignedIn = 'signed-in'
}

const OTHER_NAME: Record<string, string> = { '127.0.0.1': 'localhost', localhost: '127.0.0.1' };

export function urlIn(url: string, context: Context): string {
  const parsed = URL.canParse(url) ? new URL(url) : null;
  const other = parsed ? OTHER_NAME[parsed.hostname] : undefined;
  if (context !== Context.SignedOut || !parsed || other === undefined) {
    return url;
  }
  parsed.hostname = other;

  return parsed.toString();
}
