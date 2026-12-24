export const PAUSE_MS = 10 * 60 * 1000;

export type Moment = { lastChangeAt: number | null; lastCheckpointAt: number | null; now: number; agentWriting: boolean };

export function pauseDue({ lastChangeAt, lastCheckpointAt, now, agentWriting }: Moment): boolean {
  if (agentWriting || lastChangeAt === null) {
    return false;
  }
  const changedSince = lastCheckpointAt === null || lastChangeAt > lastCheckpointAt;

  return changedSince && now - lastChangeAt >= PAUSE_MS;
}
