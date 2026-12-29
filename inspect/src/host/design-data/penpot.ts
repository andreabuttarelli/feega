import { tokensOfPenpot } from '@feega/live-edit/penpot-tokens';
import { DesignTool } from '../design-tool';
import { penpotComponentOf, penpotDesignFile, penpotScreenOf } from '../penpot/penpot-components';
import { withinLimits } from './limits';
import { findItem } from './outline';
import { DesignKind, DesignRefusal, type DesignData, type DesignItem } from './types';

type Json = Record<string, unknown>;

const ROOT_FRAME = '00000000-0000-0000-0000-000000000000';

const objectOf = (value: unknown): Json => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');
const sizeOf = (value: unknown): number | null => (typeof value === 'number' ? value : null);

const textIn = (node: unknown): string => {
  const { text, children } = objectOf(node);

  return typeof text === 'string' ? text : listOf(children).map(textIn).join('');
};

function itemOf(objects: Json, id: string): DesignItem {
  const shape = objectOf(objects[id]);
  const text = shape.type === 'text' ? textIn(shape.content) : '';

  return {
    id,
    name: textOf(shape.name),
    kind: textOf(shape.type),
    width: sizeOf(shape.width),
    height: sizeOf(shape.height),
    ...(text && { text }),
    children: listOf(shape.shapes).map((child) => itemOf(objects, textOf(child)))
  };
}

export function penpotData(file: unknown): DesignData {
  const data = objectOf(objectOf(file).data);
  const pages = objectOf(data.pagesIndex);
  withinLimits(file);
  for (const page of Object.values(pages)) {
    const objects = objectOf(objectOf(page).objects);
    withinLimits(objects[ROOT_FRAME], (shape) => listOf(objectOf(shape).shapes).map((id) => objects[textOf(id)]));
  }
  const pageOf = new Map<string, string>();
  const items = listOf(data.pages).flatMap((pageId) => {
    const objects = objectOf(objectOf(pages[textOf(pageId)]).objects);

    return listOf(objectOf(objects[ROOT_FRAME]).shapes).map((id) => {
      pageOf.set(textOf(id), textOf(pageId));

      return itemOf(objects, textOf(id));
    });
  });

  const shapeOf = (id: string) => {
    const pageId = pageOf.get(id);
    if (!pageId) {
      throw new DesignRefusal(`${id} is not a top level item of this file. Take ids from the outline.`);
    }

    return { id, pageId };
  };

  const library = penpotDesignFile(file);

  return {
    kind: DesignKind.Penpot,
    tool: DesignTool.Penpot,
    name: textOf(objectOf(file).name),
    items,
    components: () => library.components.map(({ id, name, variants }) => ({ id, name, variants: variants.map((variant) => Object.values(variant.values).join(' / ')) })),
    tokens: async () => tokensOfPenpot(file).tokens,
    picture: async () => null,
    source: ({ screens, components }) => ({
      tool: DesignTool.Penpot,
      folder: DesignKind.Penpot,
      images: {},
      imageRefs: [],
      fonts: [],
      read: () => ({
        design: {
          components: components.map((id) => library.components.find((one) => one.id === id) ?? penpotComponentOf(file, id, findItem(items, id)?.name ?? id, shapeOf(id).pageId)),
          warnings: []
        },
        screens: screens.map(({ id, ids, name }) => penpotScreenOf(file, id, name, ids.map(shapeOf)))
      })
    })
  };
}
