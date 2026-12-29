import { z } from 'zod';
import { MAX_TITLE, editsShape, id, sha, version } from '$lib/web-boards/edit-shape';
import { EditKind, type BoardEdits, type ChangeEdit, type ItemEdit, type Sheet } from '$lib/web-boards/edits';
import { BoardsRefusal, type SaveAsk } from '$lib/web-boards/types';
import { FrameFlavor, extOfFlavor } from '../../../../packages/boards/src/frame-flavor';
import { KINDS } from '../../../../packages/boards/src/kinds';
import { ItemKind, parseLayout, type Placement } from '../../../../packages/boards/src/model';
import { LIMITS } from './limits';
import { BoardsRefused } from './refused';
import { shaOf } from './work-files';

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

const askShape = z.object({
  edits: editsShape(LIMITS.items),
  contents: z.record(sha, z.string().regex(BASE64)),
  have: z.record(id, version)
});

const titleShape = z.object({ title: z.string().trim().min(1).max(MAX_TITLE) });

export type Asked = { edits: BoardEdits; contents: Map<string, Buffer>; have: Record<string, string> };

export const invalid = (item: string | null = null): BoardsRefused => new BoardsRefused(BoardsRefusal.Invalid, item);

const starts = (bytes: Buffer, text: string, at = 0): boolean => bytes.subarray(at, at + text.length).toString('latin1') === text;

const IMAGE_MARKS: [string, (bytes: Buffer) => boolean][] = [
  ['png', (bytes) => starts(bytes, '\x89PNG\r\n\x1a\n')],
  ['jpg', (bytes) => starts(bytes, '\xff\xd8\xff')],
  ['gif', (bytes) => starts(bytes, 'GIF87a') || starts(bytes, 'GIF89a')],
  ['webp', (bytes) => starts(bytes, 'RIFF') && starts(bytes, 'WEBP', 8)]
];

export const imageExtOf = (bytes: Buffer): string | null => IMAGE_MARKS.find(([, matches]) => matches(bytes))?.[0] ?? null;

const FRAME_EXTS = Object.values(FrameFlavor).map(extOfFlavor);

const sourceExtOf = (source: string): string => source.split('.').pop() ?? '';

function extFor(item: Placement, bytes: Buffer): string {
  if (item.kind === ItemKind.Image) {
    const ext = imageExtOf(bytes);
    if (!ext) {
      throw invalid(item.id);
    }

    return ext;
  }
  if (item.kind === ItemKind.Frame) {
    return FRAME_EXTS.find((ext) => ext === sourceExtOf(item.source)) ?? KINDS[ItemKind.Frame].ext;
  }

  return KINDS[item.kind].ext;
}

function checkContent(kind: ItemKind, id: string, bytes: Buffer): void {
  const isImage = kind === ItemKind.Image;
  if (bytes.length > (isImage ? LIMITS.fileBytes : LIMITS.textBytes)) {
    throw new BoardsRefused(BoardsRefusal.TooLarge, id);
  }

  const fits = isImage ? imageExtOf(bytes) !== null : KINDS[kind].valid(bytes.toString('utf8'));
  if (!fits) {
    throw invalid(id);
  }
}

function cleaned(item: Placement, bytes: Buffer): Placement {
  const [placed] = parseLayout(JSON.stringify({ items: [{ ...item, source: `${item.id}.${extFor(item, bytes)}` }] }), '').items;
  if (!placed) {
    throw invalid(item.id);
  }

  return placed;
}

const WRITABLE = new Set([ItemKind.Text, ItemKind.Doc, ItemKind.Link]);

async function checkedChange(edit: ChangeEdit, sheet: Sheet, read: (sha: string) => Promise<Buffer>): Promise<ChangeEdit> {
  if (!edit.content || !edit.item) {
    return { ...edit, content: undefined, item: undefined };
  }

  const kind = sheet.items.find((one) => one.id === edit.id)?.kind ?? edit.item.kind;
  if (!WRITABLE.has(kind) || edit.item.id !== edit.id || edit.item.kind !== kind) {
    throw invalid(edit.id);
  }
  const bytes = await read(edit.content.now);
  checkContent(kind, edit.id, bytes);

  return { ...edit, item: cleaned(edit.item, bytes) };
}

async function checkedEdit(edit: ItemEdit, sheet: Sheet, read: (sha: string) => Promise<Buffer>): Promise<ItemEdit> {
  if (edit.kind === EditKind.Remove) {
    return edit;
  }
  if (edit.kind === EditKind.Change) {
    return checkedChange(edit, sheet, read);
  }

  const bytes = await read(edit.content);
  checkContent(edit.item.kind, edit.item.id, bytes);

  return { ...edit, item: cleaned(edit.item, bytes) };
}

export async function checkedEdits(edits: BoardEdits, sheet: Sheet, read: (sha: string) => Promise<Buffer>): Promise<BoardEdits> {
  const items: ItemEdit[] = [];
  for (const edit of edits.items) {
    items.push(await checkedEdit(edit, sheet, read));
  }

  return { ...edits, items };
}

export function askedOf(body: unknown): Asked {
  const parsed = askShape.safeParse(body);
  if (!parsed.success) {
    throw invalid();
  }

  const { edits, contents, have } = parsed.data as unknown as SaveAsk;
  const bytes = new Map(Object.entries(contents).map(([claimed, base64]) => [claimed, Buffer.from(base64, 'base64')]));
  if ([...bytes].some(([claimed, one]) => shaOf(one) !== claimed)) {
    throw invalid();
  }

  return { edits, contents: bytes, have };
}

export function titleOf(body: unknown): string {
  const parsed = titleShape.safeParse(body);
  if (!parsed.success) {
    throw invalid();
  }

  return parsed.data.title;
}
