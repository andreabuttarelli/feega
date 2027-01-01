import type { DirectBlock, DirectTurn } from '../../../../packages/direct-answer/src';

export const PICTURED_USER_TURNS = 3;
export const PICTURE_WORD = '[picture]';

export type PictureData = { mimeType: string; data: string };
export type PictureLoader = (id: string) => Promise<PictureData | null>;

const hasRefs = (turn: DirectTurn): boolean => Array.isArray(turn.content) && turn.content.some((block) => block.type === 'image' && 'id' in block);

function keptTurns(turns: readonly DirectTurn[]): Set<number> {
  const kept = new Set<number>();
  for (let index = turns.length - 1; index >= 0 && kept.size < PICTURED_USER_TURNS; index -= 1) {
    if (turns[index].role === 'user' && hasRefs(turns[index])) {
      kept.add(index);
    }
  }

  return kept;
}

export function keptPictureIds(turns: readonly DirectTurn[]): string[] {
  const kept = keptTurns(turns);
  const ids: string[] = [];
  turns.forEach((turn, index) => {
    if (!kept.has(index) || !Array.isArray(turn.content)) {
      return;
    }
    for (const block of turn.content) {
      if (block.type === 'image' && 'id' in block) {
        ids.push(block.id);
      }
    }
  });

  return [...new Set(ids)];
}

async function modelBlocks(blocks: DirectBlock[], keep: boolean, load: PictureLoader): Promise<DirectBlock[] | null> {
  const kept: DirectBlock[] = [];
  for (const block of blocks) {
    if (block.type !== 'image' || !('id' in block)) {
      kept.push(block);
      continue;
    }
    if (!keep) {
      kept.push({ type: 'text', text: PICTURE_WORD });
      continue;
    }
    const picture = await load(block.id);
    if (!picture) {
      return null;
    }
    kept.push({ type: 'image', source: { type: 'base64', media_type: picture.mimeType, data: picture.data } });
  }

  return kept;
}

export async function toModelTurns(turns: readonly DirectTurn[], load: PictureLoader): Promise<DirectTurn[] | null> {
  const keep = keptTurns(turns);
  const model: DirectTurn[] = [];

  for (let index = 0; index < turns.length; index += 1) {
    const turn = turns[index];
    if (!Array.isArray(turn.content)) {
      model.push(turn);
      continue;
    }
    const content = await modelBlocks(turn.content, keep.has(index), load);
    if (!content) {
      return null;
    }
    model.push({ role: turn.role, content });
  }

  return model;
}
