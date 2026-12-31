import { OneChatMode } from '../transport/trail-leg';
import { newTrailId, type Trails } from '../transport/trails';

export type Opened = { id: string; stay: boolean };

export async function openOrReuse(trails: Trails, created: string, project: string, makeId: () => string = newTrailId): Promise<string> {
  const existing = trails.holding(created);
  if (existing) {
    return existing.id;
  }

  const id = makeId();
  await trails.begin(id, { chat: created, project });

  return id;
}

export async function openedFor(trails: Trails, created: string, project: string, mode: OneChatMode, makeId: () => string = newTrailId): Promise<Opened> {
  if (mode === OneChatMode.Off) {
    return { id: created, stay: false };
  }

  const id = await openOrReuse(trails, created, project, makeId);

  return { id, stay: true };
}
