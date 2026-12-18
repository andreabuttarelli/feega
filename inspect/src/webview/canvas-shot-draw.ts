import type { ShotPlan, ShotTile } from './canvas-shot-plan';

const MAX_SIDE_PX = 2400;
const BACKDROP = '#f4f4f5';
const EMPTY_TILE = '#e4e4e7';
const LABEL_INK = '#52525b';
const LABEL_PX = 14;
const LABEL_GAP = 8;
const PNG_PREFIX = 'data:image/png;base64,';

const load = (url: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });

export async function drawShot(plan: ShotPlan): Promise<string | null> {
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(plan.width, plan.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(plan.width * scale));
  canvas.height = Math.max(1, Math.round(plan.height * scale));
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  const images = await Promise.all(plan.tiles.map((tile) => (tile.url ? load(tile.url) : Promise.resolve(null))));

  context.fillStyle = BACKDROP;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `${LABEL_PX}px system-ui, sans-serif`;
  plan.tiles.forEach((tile: ShotTile, index) => {
    const x = (tile.x - plan.x) * scale;
    const y = (tile.y - plan.y) * scale;
    const image = images[index];
    context.fillStyle = EMPTY_TILE;
    context.fillRect(x, y, tile.width * scale, tile.height * scale);
    if (image) {
      context.drawImage(image, 0, 0, image.naturalWidth, Math.min(image.naturalHeight, (tile.height * image.naturalWidth) / tile.width), x, y, tile.width * scale, tile.height * scale);
    }
    context.fillStyle = LABEL_INK;
    context.fillText(tile.label, x, Math.max(LABEL_PX, y - LABEL_GAP));
  });

  return canvas.toDataURL('image/png').slice(PNG_PREFIX.length);
}
