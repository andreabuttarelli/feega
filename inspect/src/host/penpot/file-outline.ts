type Json = Record<string, unknown>;

export type BoardEntry = { id: string; name: string };
export type PageOutline = { id: string; name: string; boards: BoardEntry[] };
export type FileOutline = { name: string; pages: PageOutline[] };

export type ShapeOutline = {
  id: string;
  name: string;
  type: string;
  box: { x: unknown; y: unknown; width: unknown; height: unknown };
  hidden?: true;
  component?: true;
  layout?: { kind: unknown; direction: unknown; gap: unknown };
  fills?: unknown[];
  strokes?: { color: unknown; width: unknown }[];
  radius?: unknown[];
  text?: string;
  font?: { family: unknown; size: unknown };
  children?: ShapeOutline[];
};

const ROOT_FRAME = '00000000-0000-0000-0000-000000000000';
const BOARD = 'frame';
const TEXT = 'text';
const RADII = ['r1', 'r2', 'r3', 'r4'];
const FLOWING = new Set(['flex', 'grid']);

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const objectOf = (value: unknown): Json => (isObject(value) ? value : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const nonEmpty = <T>(list: T[]): T[] | undefined => (list.length ? list : undefined);

function pagesOf(file: unknown): { id: string; name: string; objects: Json }[] {
  const data = objectOf(objectOf(file).data);
  const index = objectOf(data.pagesIndex);

  return listOf(data.pages).flatMap((id) => {
    const page = objectOf(index[textOf(id)]);

    return page.objects ? [{ id: textOf(id), name: textOf(page.name), objects: objectOf(page.objects) }] : [];
  });
}

export function boardsOf(file: unknown): FileOutline {
  const pages = pagesOf(file).map(({ id, name, objects }) => {
    const boards = listOf(objectOf(objects[ROOT_FRAME]).shapes)
      .map((child) => objectOf(objects[textOf(child)]))
      .filter((shape) => shape.type === BOARD)
      .map((shape) => ({ id: textOf(shape.id), name: textOf(shape.name) }));

    return { id, name, boards };
  });

  return { name: textOf(objectOf(file).name), pages };
}

function leavesOf(node: unknown): Json[] {
  const children = listOf(objectOf(node).children);

  return children.length ? children.flatMap(leavesOf) : [objectOf(node)];
}

function textShape(shape: Json): Pick<ShapeOutline, 'text' | 'font'> {
  const leaves = leavesOf(shape.content).filter((leaf) => typeof leaf.text === 'string');
  const first = leaves[0] ?? {};

  return { text: leaves.map((leaf) => leaf.text).join(''), font: { family: first.fontFamily, size: first.fontSize } };
}

function outlineOf(objects: Json, id: string): ShapeOutline {
  const shape = objectOf(objects[id]);
  const bounds = objectOf(shape.selrect);
  const layers = listOf(shape.shapes).map(textOf);
  const outline: ShapeOutline = {
    id,
    name: textOf(shape.name),
    type: textOf(shape.type),
    box: { x: shape.x ?? bounds.x, y: shape.y ?? bounds.y, width: shape.width ?? bounds.width, height: shape.height ?? bounds.height },
    hidden: shape.hidden === true ? true : undefined,
    component: shape.componentId ? true : undefined,
    layout: shape.layout ? { kind: shape.layout, direction: shape.layoutFlexDir, gap: shape.layoutGap } : undefined,
    fills: nonEmpty(listOf(shape.fills).map((fill) => objectOf(fill).fillColor).filter(Boolean)),
    strokes: nonEmpty(listOf(shape.strokes).map((stroke) => ({ color: objectOf(stroke).strokeColor, width: objectOf(stroke).strokeWidth }))),
    radius: nonEmpty(RADII.map((corner) => shape[corner]).filter((value) => value !== undefined)),
    children: nonEmpty((FLOWING.has(textOf(shape.layout)) ? layers.reverse() : layers).map((child) => outlineOf(objects, child)))
  };

  return shape.type === TEXT ? { ...outline, ...textShape(shape) } : outline;
}

const pageWith = (file: unknown, boardId: string) => pagesOf(file).find(({ objects }) => objectOf(objects[boardId]).type === BOARD);

export function boardOf(file: unknown, boardId: string): ShapeOutline | null {
  const page = pageWith(file, boardId);

  return page ? outlineOf(page.objects, boardId) : null;
}

export function boardEntryOf(file: unknown, boardId: string): (BoardEntry & { page: string }) | null {
  const page = pageWith(file, boardId);

  return page ? { id: boardId, name: textOf(objectOf(page.objects[boardId]).name), page: page.name } : null;
}
