export const GUEST_MINTS_PER_MINUTE = 10;

const WINDOW_MS = 60_000;

const minted = new Map<string, number[]>();

export function guestMintAllowed(sid: string, address: string, now: number): boolean {
  const key = `${sid}|${address}`;
  const recent = (minted.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= GUEST_MINTS_PER_MINUTE) {
    minted.set(key, recent);

    return false;
  }

  minted.set(key, [...recent, now]);

  return true;
}

export const resetGuestMints = () => minted.clear();
