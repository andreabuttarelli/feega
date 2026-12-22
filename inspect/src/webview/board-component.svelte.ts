import { addVariant, blankComponent, parseComponent, removeVariant, renameVariant, serializeComponent, setVariantProps, suggestVariants, withVariants, withWidth, type ComponentSpec } from '../../../packages/boards/src/component';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import type { MountStatus, Controls } from './canvas-card';
import { cellsFrom, hasSuggestions, liveMessageOf, rowRevOf, suggestableOf, variantAt, type Cell } from './board-component';
import { sidesFor } from './board-area-state.svelte';
import { insideFrameOf } from './board-inside';
import { addItem, boardOf, checkpoint, writeContent } from './boards-state.svelte';

export const componentView = $state({ variant: null as number | null, cells: {} as Record<string, Cell[]>, controls: {} as Record<string, Controls>, revs: {} as Record<string, string> });

export const specOf = (item: Item | undefined): ComponentSpec | null => (item?.kind === ItemKind.Component ? parseComponent(item.content) : null);

const itemOf = (boardId: string, id: string): Item | undefined => boardOf(boardId)?.items.find((one) => one.id === id);

export function pushRow(item: Item, spec: ComponentSpec) {
  insideFrameOf(item.id)?.contentWindow?.postMessage(liveMessageOf(spec, sidesFor(item.id, spec)), '*');
}

export function heardComponent(boardId: string, key: string, report: MountStatus) {
  const item = itemOf(boardId, key);
  const spec = specOf(item);
  if (item && spec && report.kind === 'controls') {
    componentView.controls[key] = report.controls;
  }
  if (!item || !spec || report.kind !== 'ready') {
    return;
  }
  componentView.controls[key] = report.controls;
  componentView.cells[key] = cellsFrom(report.cells);
  report.rev !== undefined && report.rev !== rowRevOf(spec, sidesFor(key, spec)) && pushRow(item, spec);
}

function save(boardId: string, item: Item, spec: ComponentSpec) {
  checkpoint(boardId);
  writeContent(boardId, item.id, serializeComponent(spec));
  pushRow(item, spec);
}

function edit(boardId: string, id: string, change: (spec: ComponentSpec) => ComponentSpec) {
  const item = itemOf(boardId, id);
  const spec = specOf(item);
  item && spec && save(boardId, item, change(spec));
}

export const setProps = (boardId: string, id: string, variant: number, props: Record<string, unknown>) => edit(boardId, id, (spec) => setVariantProps(spec, variant, props));

export function duplicateVariant(boardId: string, id: string, variant: number) {
  edit(boardId, id, (spec) => addVariant(spec, variant));
  componentView.variant = (specOf(itemOf(boardId, id))?.variants.length ?? 1) - 1;
}

export function dropVariant(boardId: string, id: string, variant: number) {
  edit(boardId, id, (spec) => removeVariant(spec, variant));
  componentView.variant = Math.max(0, variant - 1);
}

export const nameVariant = (boardId: string, id: string, variant: number, name: string) => edit(boardId, id, (spec) => renameVariant(spec, variant, name));

export const setWidth = (boardId: string, id: string, width: number | null) => edit(boardId, id, (spec) => withWidth(spec, width));

export function suggest(boardId: string, id: string): boolean {
  const found = suggestVariants(suggestableOf(componentView.controls[id] ?? null));
  if (!hasSuggestions(found)) {
    return false;
  }
  edit(boardId, id, (spec) => withVariants(spec, found));
  componentView.variant = 0;

  return true;
}

export function chooseAt(item: Item, at: { x: number; y: number }) {
  componentView.variant = variantAt(componentView.cells[item.id] ?? [], at);
}

export type Picked = { file: string; name: string; props?: Record<string, unknown> };

export function addComponent(boardId: string, from: Picked, at?: { x: number; y: number }): string | null {
  return addItem(boardId, { kind: ItemKind.Component, content: serializeComponent(blankComponent(from.file, from.name, from.props)), ...(at && { at }) });
}
