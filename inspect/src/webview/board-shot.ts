import { NOT_LOOKED, type CanvasShotReply } from '../agents/canvas-shot';
import { connectorPath, parseConnector, type ConnectorContent } from '../../../packages/boards/src/connector';
import { headingOf, parseLink } from '../../../packages/boards/src/kinds';
import { ItemKind, hull, type Board, type Box, type Item } from '../../../packages/boards/src/model';
import { FILLS, PAGE_INK, SHAPES, ShapeId, parseShape, type FillSpec, type ShapeContent } from '../../../packages/boards/src/shape';

const MARGIN = 48;
const MAX_SIDE_PX = 2400;
const BACKDROP = '#161616';
const SURFACE = '#0f0f0f';
const EDGE = '#2c2c2c';
const INK = '#ededed';
const MUTED = '#8f8f8f';
const BODY_PX = 18;
const SMALL_PX = 13;
const HEADING_PX = 46;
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

function drawRows(context: CanvasRenderingContext2D, item: Item, rows: string[][], paint: FillSpec): void {
  if (rows.length === 0) {
    return;
  }
  const cols = Math.max(1, ...rows.map((one) => one.length));
  const rowH = item.h / rows.length;
  const colW = item.w / cols;
  context.save();
  context.strokeStyle = paint.stroke;
  context.lineWidth = 1;
  for (let r = 1; r < rows.length; r++) {
    context.beginPath();
    context.moveTo(item.x, item.y + r * rowH);
    context.lineTo(item.x + item.w, item.y + r * rowH);
    context.stroke();
  }
  for (let c = 1; c < cols; c++) {
    context.beginPath();
    context.moveTo(item.x + c * colW, item.y);
    context.lineTo(item.x + c * colW, item.y + item.h);
    context.stroke();
  }
  context.restore();
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell !== '') {
        write(context, cell, item.x + c * colW + 6, item.y + r * rowH + 6, colW - 12, rowH - 12, SMALL_PX + 2, paint.ink);
      }
    })
  );
}

function drawShape(context: CanvasRenderingContext2D, item: Item, shape: ShapeContent): void {
  const spec = SHAPES[shape.shape];
  const paint = FILLS[shape.fill];
  context.save();
  context.translate(item.x, item.y);
  const outline = new Path2D(spec.path(item.w, item.h));
  if (paint.fill !== 'none') {
    context.fillStyle = paint.fill;
    context.fill(outline);
  }
  context.strokeStyle = paint.stroke;
  context.lineWidth = 2;
  context.stroke(outline);
  context.restore();
  if (shape.shape === ShapeId.Table) {
    drawRows(context, item, shape.rows ?? [], paint);

    return;
  }
  const box = spec.textBox(item.w, item.h);
  const words = [shape.title, shape.text].filter((one) => one !== '').join('\n');
  if (words !== '') {
    write(context, words, item.x + box.x, item.y + box.y, box.w, box.h, BODY_PX, paint.ink === PAGE_INK ? INK : paint.ink);
  }
}

const POINT = /[MLQ](-?[\d.]+) (-?[\d.]+)/g;
const ARROW_LENGTH = 10;
const ARROW_HALF = 4;

function arrowAt(context: CanvasRenderingContext2D, tip: { x: number; y: number }, from: { x: number; y: number }): void {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return;
  }
  const ux = dx / length;
  const uy = dy / length;
  const base = { x: tip.x - ux * ARROW_LENGTH, y: tip.y - uy * ARROW_LENGTH };
  context.save();
  context.fillStyle = INK;
  context.beginPath();
  context.moveTo(tip.x, tip.y);
  context.lineTo(base.x - uy * ARROW_HALF, base.y + ux * ARROW_HALF);
  context.lineTo(base.x + uy * ARROW_HALF, base.y - ux * ARROW_HALF);
  context.closePath();
  context.fill();
  context.restore();
}

function drawConnector(context: CanvasRenderingContext2D, content: ConnectorContent, boxes: Record<string, Box>): void {
  const path = connectorPath(content, boxes);
  context.save();
  context.strokeStyle = INK;
  context.lineWidth = 2;
  context.stroke(new Path2D(path.d));
  context.restore();
  const points = [...path.d.matchAll(POINT)].map((match) => ({ x: Number(match[1]), y: Number(match[2]) }));
  if (points.length >= 2) {
    content.endArrow && arrowAt(context, points[points.length - 1], points[points.length - 2]);
    content.startArrow && arrowAt(context, points[0], points[1]);
  }
  if (content.label !== '') {
    write(context, content.label, path.labelAt.x - 60, path.labelAt.y - BODY_PX, 120, BODY_PX * 2, SMALL_PX + 2, INK);
  }
}

async function paint(context: CanvasRenderingContext2D, item: Item, frameShot: FrameShot, boxes: Record<string, Box>): Promise<Painted> {
  const inner = { x: item.x + PAD, y: item.y + PAD, w: item.w - PAD * 2, h: item.h - PAD * 2 };
  if (item.kind === ItemKind.Text) {
    const heading = headingOf(item.content);
    write(context, heading ?? item.content, item.x, item.y, item.w, item.h, heading === null ? BODY_PX : HEADING_PX, INK);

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
  if (item.kind === ItemKind.Shape) {
    const shape = parseShape(item.content);
    if (!shape) {
      return Painted.Missing;
    }
    drawShape(context, item, shape);

    return Painted.Drawn;
  }
  if (item.kind === ItemKind.Connector) {
    const content = parseConnector(item.content);
    if (!content) {
      return Painted.Missing;
    }
    drawConnector(context, content, boxes);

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
  const boxes: Record<string, Box> = Object.fromEntries(board.items.map((one) => [one.id, { x: one.x, y: one.y, w: one.w, h: one.h }]));
  const isSection = (item: Item): boolean => item.kind === ItemKind.Shape && parseShape(item.content)?.shape === ShapeId.Section;
  const ordered = [...items.filter(isSection), ...items.filter((one) => !isSection(one) && one.kind !== ItemKind.Connector), ...items.filter((one) => one.kind === ItemKind.Connector)];
  const painted: Painted[] = [];
  for (const item of ordered) {
    painted.push(await paint(context, item, frameShot, boxes));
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
