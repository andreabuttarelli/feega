import type { FigmaFile, FigmaNode, FigmaPaint } from './figma-file';
import { IMAGE_REF } from './safe';

export type ImageNode = { ref: string; layer: string };

export type ImageUrls = Record<string, string>;

const IMAGE_PAINT = 'IMAGE';

export const imagePaints = (paints: FigmaPaint[] | undefined): FigmaPaint[] => (paints ?? []).filter((paint) => paint.type === IMAGE_PAINT && paint.visible !== false);

export const imageRefOf = (paint: FigmaPaint): string | null => (paint.imageRef && IMAGE_REF.test(paint.imageRef) ? paint.imageRef : null);

function collect(node: FigmaNode, found: ImageNode[]) {
  for (const paint of imagePaints(node.fills)) {
    const ref = imageRefOf(paint);
    if (ref && !found.some((image) => image.ref === ref && image.layer === node.name)) {
      found.push({ ref, layer: node.name });
    }
  }
  node.children?.forEach((child) => collect(child, found));
}

export function imageNodesOf(file: FigmaFile): ImageNode[] {
  const found: ImageNode[] = [];
  collect(file.document, found);

  return found;
}
