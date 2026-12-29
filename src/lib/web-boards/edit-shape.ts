import { z } from 'zod';
import { ItemKind, MAX_NAME, isSafeId } from '../../../packages/boards/src/model';
import { EditKind } from './edits';

export const MAX_POINT = 1_000_000;
const MAX_SIDE = 20_000;
export const MAX_TITLE = 120;
const MAX_AUTHOR = 80;
const SHA = /^[0-9a-f]{40}$/;

export const id = z.string().refine(isSafeId);
export const sha = z.string().regex(SHA);
export const version = z.union([sha, z.literal('')]);
const spot = z.number().finite().min(-MAX_POINT).max(MAX_POINT);
const side = z.number().finite().positive().max(MAX_SIDE);
const name = z.string().max(MAX_NAME);
const author = z.string().max(MAX_AUTHOR).nullable();
const direction = z.unknown().optional();

const placement = z.object({ id, kind: z.nativeEnum(ItemKind), x: spot, y: spot, w: side, h: side, author, source: z.string(), name: name.optional(), hidden: z.literal(true).optional(), locked: z.literal(true).optional(), direction });

const fields = z.object({ x: spot, y: spot, w: side, h: side, name: name.nullable(), hidden: z.boolean(), locked: z.boolean() }).partial();

const edit = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal(EditKind.Add), item: placement, content: sha }),
  z.object({ kind: z.literal(EditKind.Change), id, now: fields, content: z.object({ was: version, now: sha }).optional(), item: placement.optional(), mark: z.object({ author, direction }).optional() }),
  z.object({ kind: z.literal(EditKind.Remove), id, content: version })
]);

export const editsShape = (maxItems: number) => z.object({ title: z.string().trim().min(1).max(MAX_TITLE).optional(), order: z.array(id).max(maxItems).optional(), items: z.array(edit).max(2 * maxItems) });
