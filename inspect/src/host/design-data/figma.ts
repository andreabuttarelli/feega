import type { FigmaFile, FigmaNode } from '@feega/figma-components/figma-file';
import { imageNodesOf } from '@feega/figma-components/images';
import { figmaScreenOf } from '@feega/figma-components/page-plan';
import { readFigmaFile } from '@feega/figma-components/read';
import { screenOfNodes } from '@feega/figma-components/screens';
import type { ImportToken } from '@feega/live-edit/import-kinds';
import { DesignTool } from '../design-tool';
import { figmaSource, type ImportedComponents } from '../figma-components';
import { findItem } from './outline';
import { DesignKind, DesignRefusal, type DesignData, type DesignItem } from './types';

export type FigmaReads = { imported: ImportedComponents; tokens: () => Promise<ImportToken[]>; picture: (id: string) => Promise<string | null>; note?: string };

const GROUPING = new Set(['CANVAS', 'SECTION']);

const topNodes = (node: FigmaNode): FigmaNode[] => (node.children ?? []).flatMap((child) => (GROUPING.has(child.type) ? topNodes(child) : [child]));

function itemOf(node: FigmaNode): DesignItem {
  return {
    id: node.id,
    name: node.name,
    kind: node.type.toLowerCase(),
    width: node.absoluteBoundingBox?.width ?? null,
    height: node.absoluteBoundingBox?.height ?? null,
    ...(node.characters && { text: node.characters }),
    ...((node.type === 'COMPONENT' || node.type === 'COMPONENT_SET') && { reusable: true }),
    children: (node.children ?? []).filter((child) => child.visible !== false).map(itemOf)
  };
}

export function figmaData({ imported, tokens, picture, note }: FigmaReads): DesignData {
  const { file, variables, images } = imported;
  const nodes = new Map(topNodes(file.document).map((node) => [node.id, node]));
  const items = [...nodes.values()].filter((node) => node.visible !== false).map(itemOf);
  const library = readFigmaFile(file, variables, images);

  const nodeAt = (id: string): FigmaNode => {
    const node = nodes.get(id);
    if (!node) {
      throw new DesignRefusal(`${id} is not a top level item of this file. Take ids from the outline.`);
    }

    return node;
  };

  return {
    kind: DesignKind.Figma,
    tool: DesignTool.Figma,
    name: file.document.name,
    items,
    note,
    components: () => library.components.map(({ id, name, variants }) => ({ id, name, variants: variants.map((variant) => Object.values(variant.values).join(' / ')) })),
    tokens,
    picture,
    source: ({ screens, components }) => {
      const asked = [...screens.flatMap((screen) => screen.ids), ...components.filter((id) => findItem(items, id) && nodes.has(id))].map(nodeAt);
      const whole = figmaSource(imported);

      return {
        ...whole,
        imageRefs: asked.flatMap((node) => imageNodesOf({ ...file, document: node } as FigmaFile)),
        read: (urls) => {
          const made = readFigmaFile(file, variables, urls);

          return {
            design: { components: made.components.filter((one) => components.includes(one.id)), warnings: made.warnings },
            screens: screens.map(({ id, ids, name }) => figmaScreenOf(file, screenOfNodes(id, name, ids.map(nodeAt)), variables, urls))
          };
        }
      };
    }
  };
}
