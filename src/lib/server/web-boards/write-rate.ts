const WINDOW_MS = 60_000;
const MOST_WRITES = 30;
const MOST_KEYS = 5_000;

const recent = new Map<string, number[]>();

export function mayWrite(key: string, nowMs: number): boolean {
  const kept = (recent.get(key) ?? []).filter((atMs) => nowMs - atMs < WINDOW_MS);
  if (kept.length >= MOST_WRITES) {
    return false;
  }
  if (recent.size >= MOST_KEYS) {
    recent.clear();
  }
  recent.set(key, [...kept, nowMs]);

  return true;
}
