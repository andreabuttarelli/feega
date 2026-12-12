export const HOLD_MS = 3500;

export function spotlight() {
  let holder: string | null = null;
  let since = 0;

  return {
    claim(id: string, now: number, active: string[]): boolean {
      if (holder === id) {
        return true;
      }
      const free = holder === null || !active.includes(holder) || now - since >= HOLD_MS;
      if (!free) {
        return false;
      }
      holder = id;
      since = now;

      return true;
    }
  };
}
