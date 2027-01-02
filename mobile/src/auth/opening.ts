const SIGNED_OUT = 'SIGNED_OUT';

export async function storedSession<S>(storage: { getItem: (key: string) => Promise<string | null> }, key: string): Promise<S | null> {
  try {
    const session = JSON.parse((await storage.getItem(key)) ?? 'null') as { refresh_token?: string; user?: { id?: string } } | null;

    return session?.refresh_token && session.user?.id ? (session as S) : null;
  } catch {
    return null;
  }
}

export const sessionAfter = <S>(event: string, next: S | null, current: S | null): S | null => next ?? (event === SIGNED_OUT ? null : current);

export const isLive = (session: { expires_at?: number } | null, now: number = Date.now()): boolean => session !== null && (session.expires_at ?? Infinity) * 1000 > now;
