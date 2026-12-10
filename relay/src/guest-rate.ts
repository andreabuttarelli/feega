import { GUEST_ADMITS_PER_MINUTE } from './limits';

const WINDOW_MS = 60_000;

export function guestAdmittable(seen: Map<string, number>, userId: string, now: number): boolean {
  for (const [id, at] of seen) {
    now - at > WINDOW_MS && seen.delete(id);
  }
  if (seen.has(userId)) {
    return true;
  }
  if (seen.size >= GUEST_ADMITS_PER_MINUTE) {
    return false;
  }
  seen.set(userId, now);

  return true;
}
