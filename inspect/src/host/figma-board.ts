import { serializeComponent } from '@feega/boards/component';
import { BOARDS_DIR, ItemKind, LAYOUT_FILE, serializeLayout, slug, type Layout, type Placement } from '@feega/boards/model';
import type { BoardComponent, BoardFrame } from '@feega/figma-components/board-plan';
import type { DesignTool } from './design-tool';
import type { Draft } from './figma-components';

export type Shelf = { board: string; layout: Layout };

export type BoardPlanInput = { tool: DesignTool; onto?: Shelf; title: string; taken: string[]; frames: BoardFrame[]; components: (BoardComponent & { file: string })[] };

export type BoardDrafts = { board: string; drafts: Draft[] };

const GAP = 80;
const COMPONENT_SIZE = { w: 420, h: 200 };

const idOf = (prefix: string, name: string, used: Set<string>) => slug(`${prefix}-${name}`, (id) => used.has(id)).slice(0, 60);

export function boardDrafts({ tool, onto, title, taken, frames, components }: BoardPlanInput): BoardDrafts {
  const author = `${tool} import`;
  const board = onto?.board ?? slug(title, (id) => taken.includes(id));
  const held = onto?.layout.items ?? [];
  const used = new Set(held.map(({ id }) => id));
  const under = held.length ? Math.max(...held.map(({ y, h }) => y + h)) + GAP : 0;
  const files: Draft[] = [];
  const items: Placement[] = [];
  let x = 0;

  for (const frame of frames) {
    const id = idOf('frame', frame.name, used);
    used.add(id);
    const source = `${id}.${frame.ext}`;
    items.push({ id, kind: ItemKind.Frame, x, y: under, w: frame.w, h: frame.h, author, source, name: frame.name });
    files.push({ path: `${BOARDS_DIR}/${board}/${source}`, content: frame.content });
    x += frame.w + GAP;
  }
  const top = under + Math.max(0, ...frames.map((frame) => frame.h)) + GAP;
  let left = 0;

  for (const component of components) {
    const id = idOf('component', component.name, used);
    used.add(id);
    const source = `${id}.json`;
    items.push({ id, kind: ItemKind.Component, x: left, y: top, ...COMPONENT_SIZE, w: COMPONENT_SIZE.w * Math.max(1, component.variants.length), author, source, name: component.name });
    files.push({ path: `${BOARDS_DIR}/${board}/${source}`, content: serializeComponent({ file: component.file, export: component.export, variants: component.variants }) });
    left += COMPONENT_SIZE.w * Math.max(1, component.variants.length) + GAP;
  }

  return { board, drafts: [{ path: `${BOARDS_DIR}/${board}/${LAYOUT_FILE}`, content: serializeLayout({ title: onto?.layout.title ?? title, items: [...held, ...items] }) }, ...files] };
}
