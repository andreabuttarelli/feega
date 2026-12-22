import { firstSize, type Natural } from '../../../packages/boards/src/picture';
import { ItemKind, type Box, type Item } from '../../../packages/boards/src/model';

const boxOf = ({ x, y, w, h }: Item): Box => ({ x, y, w, h });

export function visibleBox(item: Item, natural: Natural | null): Box {
  if (item.kind !== ItemKind.Image || !natural) {
    return boxOf(item);
  }
  const scale = Math.min(item.w / natural.w, item.h / natural.h);

  return { x: item.x, y: item.y, w: natural.w * scale, h: natural.h * scale };
}

export function settledBox(item: Item, natural: Natural): Box & { id: string } {
  return { id: item.id, x: item.x, y: item.y, ...firstSize(natural) };
}

export function naturalOf(src: string): Promise<Natural | null> {
  return new Promise((resolve) => {
    const picture = new Image();
    picture.onload = () => resolve(picture.naturalWidth > 0 ? { w: picture.naturalWidth, h: picture.naturalHeight } : null);
    picture.onerror = () => resolve(null);
    picture.src = src;
  });
}
