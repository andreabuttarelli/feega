import type { DirectTurn } from '../../../../packages/direct-answer/src';
import { keptPictureIds, toModelTurns } from './model-turns';
import { loadDirectPictures } from './pictures';
import { hasPictureRefs } from './turns';

export type PictureFailure = 'not_offered' | 'not_found' | 'unreadable';

export type ResolvedTurns = { ok: true; turns: DirectTurn[] } | { ok: false; error: PictureFailure };

export async function resolveModelTurns(turns: readonly DirectTurn[], where: { projectId: string | null; authorId: string | null }): Promise<ResolvedTurns> {
  if (!hasPictureRefs(turns)) {
    return { ok: true, turns: [...turns] };
  }
  if (!where.projectId || !where.authorId) {
    return { ok: false, error: 'not_found' };
  }

  const loaded = await loadDirectPictures(keptPictureIds(turns), { projectId: where.projectId, authorId: where.authorId });
  if (!loaded.ok) {
    return { ok: false, error: loaded.reason };
  }

  const model = await toModelTurns(turns, async (id) => loaded.pictures.get(id) ?? null);

  return model ? { ok: true, turns: model } : { ok: false, error: 'not_found' };
}
