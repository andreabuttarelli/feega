import { NOT_LOOKED, type CanvasShotReply } from '../agents/canvas-shot';
import { parseLink } from '../../../packages/boards/src/kinds';
import { ItemKind, hull, type Board, type Item } from '../../../packages/boards/src/model';

const MARGIN = 48;
const MAX_SIDE_PX = 2400;
const BACKDROP = '#161616';
const SURFACE = '#0f0f0f';
const EDGE = '#2c2c2c';
const INK = '#ededed';
const MUTED = '#8f8f8f';
const BODY_PX = 18;
const SMALL_PX = 13;
const LINE_GAP = 1.35;
const PAD = 16;
const PNG_PREFIX = 'data:image/png;base64,';
const NO_BOARD = 'This board does not exist.';
const NO_ITEM = 'This board has no such item.';
const EMPTY = 'The board has no items yet.';

const load = (url: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });

function lines(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  return text.split('\n').flatMap((paragraph) => {
    const out: string[] = [];
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > width) {
        out.push(line);
        line = word;
        continue;
      }
      line = next;
    }
    out.push(line);

    return out;
  });
}

function write(context: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number, px: number, ink: string) {
  context.font = `${px}px system-ui, sans-serif`;
  context.fillStyle = ink;
  context.textBaseline = 'top';
  lines(context, text, width).some((line, index) => {
    const top = y + index * px * LINE_GAP;
    if (top + px > y + height) {
      return true;
    }
    context.fillText(line, x, top);

    return false;
  });
}

export type FrameShot = (item: Item) => Promise<string | null>;

enum Painted {
  Drawn = 'drawn',
  Missing = 'missing'
}

async function paint(context: CanvasRenderingContext2D, item: Item, frameShot: FrameShot): Promise<Painted> {
  const inner = { x: item.x + PAD, y: item.y + PAD, w: item.w - PAD * 2, h: item.h - PAD * 2 };
  if (item.kind === ItemKind.Text) {
    write(context, item.content, item.x, item.y, item.w, item.h, BODY_PX, INK);

    return Painted.Drawn;
  }
  if (item.kind === ItemKind.Image) {
    const image = await load(item.content);
    image && context.drawImage(image, item.x, item.y, item.w, item.h);

    return Painted.Drawn;
  }
  if (item.kind === ItemKind.Frame || item.kind === ItemKind.View || item.kind === ItemKind.Component) {
    const png = await frameShot(item);
    const image = png ? await load(png.startsWith('data:') ? png : `${PNG_PREFIX}${png}`) : null;
    image && context.drawImage(image, item.x, item.y, item.w, item.h);

    return image ? Painted.Drawn : Painted.Missing;
  }
  if (item.kind === ItemKind.Link) {
    const link = parseLink(item.content);
    const picture = link?.image ? await load(link.image) : null;
    const top = picture ? Math.min(item.h * 0.6, (item.w * picture.naturalHeight) / picture.naturalWidth) : 0;
    picture && context.drawImage(picture, item.x, item.y, item.w, top);
    write(context, link?.title || link?.domain || 'Broken link', item.x, item.y + top + 8, item.w, item.h - top, BODY_PX, INK);
    write(context, link?.domain ?? '', item.x, item.y + top + 8 + BODY_PX * LINE_GAP, item.w, SMALL_PX * 2, SMALL_PX, MUTED);

    return Painted.Drawn;
  }
  context.fillStyle = SURFACE;
  context.strokeStyle = EDGE;
  context.fillRect(item.x, item.y, item.w, item.h);
  context.strokeRect(item.x, item.y, item.w, item.h);
  write(context, item.content.replace(/^#+\s*/gm, ''), inner.x, inner.y, inner.w, inner.h, SMALL_PX + 2, INK);

  return Painted.Drawn;
}

export async function boardShot(board: Board | null, focus: string | null, frameShot: FrameShot, noteOf: (item: Item) => string = () => ''): Promise<CanvasShotReply> {
  if (!board) {
    return { png: null, note: NO_BOARD };
  }
  const items = focus ? board.items.filter((one) => one.id === focus) : board.items;
  if (items.length === 0) {
    return { png: null, note: focus ? NO_ITEM : EMPTY };
  }
  const box = hull(items)!;
  const x = box.x - MARGIN;
  const y = box.y - MARGIN;
  const width = box.w + MARGIN * 2;
  const height = box.h + MARGIN * 2;
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    return { png: null, note: 'The board picture could not be drawn.' };
  }
  context.fillStyle = BACKDROP;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  const painted: Painted[] = [];
  for (const item of items) {
    painted.push(await paint(context, item, frameShot));
  }
  if (painted.every((one) => one === Painted.Missing)) {
    return { png: null, note: NOT_LOOKED };
  }

  const notes = items.map(noteOf).filter((note) => note !== '');

  return { png: canvas.toDataURL('image/png').slice(PNG_PREFIX.length), note: notes.length ? notes.join(' ') : null };
}

export const shotTargetOf = (focus: string | undefined): { board: string; item: string | null } => {
  const [board = '', item] = (focus ?? '').split('/');

  return { board, item: item || null };
};
