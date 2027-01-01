import { connectorPath, endPoint, parseConnector, serializeConnector } from '../../../packages/boards/src/connector';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { ShapeId, parseShape, sectionContents, serializeShape, type FillId } from '../../../packages/boards/src/shape';

export type Shift = { dx: number; dy: number };

export type CopyPlan = { id: string; kind: ItemKind; content: string; x: number; y: number; w: number; h: number; author: string | null; ext: string };

export type ContentChange = { id: string; content: string };

export const isSectionItem = (item: Item): boolean => item.kind === ItemKind.Shape && parseShape(item.content)?.shape === ShapeId.Section;

const boxesOf = (items: Item[]) => Object.fromEntries(items.map((one) => [one.id, { x: one.x, y: one.y, w: one.w, h: one.h }]));

export function withLinks(items: Item[], ids: string[]): string[] {
  const chosen = new Set(ids);

  for (const item of items) {
    if (item.kind !== ItemKind.Connector || chosen.has(item.id)) {
      continue;
    }
    const content = parseConnector(item.content);
    const from = content?.from.item ?? null;
    const to = content?.to.item ?? null;
    if (from !== null && to !== null && chosen.has(from) && chosen.has(to)) {
      chosen.add(item.id);
    }
  }

  return items.filter((one) => chosen.has(one.id)).map((one) => one.id);
}

export function remapContent(item: Pick<Item, 'kind' | 'content'>, map: Map<string, string>, shift: Shift): string {
  if (item.kind !== ItemKind.Connector) {
    return item.content;
  }
  const content = parseConnector(item.content);
  if (!content) {
    return item.content;
  }
  const remapEnd = (end: typeof content.from) => {
    if (end.item !== null) {
      const mapped = map.get(end.item);

      return mapped ? { ...end, item: mapped } : end;
    }

    return { ...end, x: end.x + shift.dx, y: end.y + shift.dy };
  };

  return serializeConnector({ ...content, from: remapEnd(content.from), to: remapEnd(content.to) });
}

export function copyPlan(items: Item[], ids: string[], nextId: (kind: ItemKind) => string, shift: Shift): CopyPlan[] {
  const chosen = new Set(withLinks(items, ids));
  const sources = items.filter((one) => chosen.has(one.id));
  const map = new Map(sources.map((one) => [one.id, nextId(one.kind)]));

  return sources.map((one) => ({ id: map.get(one.id)!, kind: one.kind, content: remapContent(one, map, shift), x: one.x, y: one.y, w: one.w, h: one.h, author: one.author, ext: one.source.split('.').pop() ?? '' }));
}

export function wireBoxes(items: Item[], ids: string[]): { id: string; x: number; y: number; w: number; h: number }[] {
  const boxes = boxesOf(items);
  const wanted = new Set(ids);

  return items.flatMap((item) => {
    if (!wanted.has(item.id) || item.kind !== ItemKind.Connector) {
      return [];
    }
    const content = parseConnector(item.content);
    if (!content) {
      return [];
    }
    const box = connectorPath(content, boxes).box;

    return [{ id: item.id, x: Math.round(box.x), y: Math.round(box.y), w: Math.max(1, Math.round(box.w)), h: Math.max(1, Math.round(box.h)) }];
  });
}

export function dragIds(items: Item[], grabbedId: string, selectedIds: string[]): string[] {
  const chosen = new Set([...selectedIds, grabbedId]);
  const plain = items.filter((one) => one.kind !== ItemKind.Connector);
  let grew = true;

  while (grew) {
    grew = false;
    for (const id of [...chosen]) {
      const item = plain.find((one) => one.id === id) ?? items.find((one) => one.id === id);
      if (!item || !isSectionItem(item)) {
        continue;
      }
      for (const inner of sectionContents(plain, id)) {
        if (!chosen.has(inner)) {
          chosen.add(inner);
          grew = true;
        }
      }
    }
  }

  const present = new Map(items.map((one) => [one.id, one]));

  return [...chosen].filter((id) => present.has(id) && present.get(id)!.kind !== ItemKind.Connector);
}

export function releasedEnds(items: Item[], gone: string[]): ContentChange[] {
  const boxes = boxesOf(items);
  const goneSet = new Set(gone);
  const changes: ContentChange[] = [];

  for (const item of items) {
    if (item.kind !== ItemKind.Connector || goneSet.has(item.id)) {
      continue;
    }
    const content = parseConnector(item.content);
    if (!content) {
      continue;
    }
    const free = (end: typeof content.from) => {
      if (end.item === null || !goneSet.has(end.item)) {
        return end;
      }
      const at = endPoint(end, boxes);

      return { item: null, side: null, x: at.x, y: at.y };
    };
    const from = free(content.from);
    const to = free(content.to);
    if (from === content.from && to === content.to) {
      continue;
    }
    changes.push({ id: item.id, content: serializeConnector({ ...content, from, to }) });
  }

  return changes;
}

export function fillChanges(items: Item[], ids: string[], fill: FillId): ContentChange[] {
  return items.flatMap((item) => {
    if (!ids.includes(item.id) || item.kind !== ItemKind.Shape) {
      return [];
    }
    const shape = parseShape(item.content);
    if (!shape || shape.fill === fill) {
      return [];
    }

    return [{ id: item.id, content: serializeShape({ ...shape, fill }) }];
  });
}
