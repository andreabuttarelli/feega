import { randomUUID } from 'node:crypto';
import { addCard, moveCard, removeCard, resizeCard, updateCard, type Card, type Edited, type Spec } from './dashboard-cards';
import { dashboardStore } from './dashboard-store';
import { tabIconOf } from './view-icon';

export enum EditOp {
  Update = 'update',
  Move = 'move',
  Resize = 'resize',
  Remove = 'remove',
  Add = 'add',
  Rename = 'rename',
  Icon = 'icon'
}

export type ViewEdit =
  | { op: EditOp.Update; at: number; patch: Card }
  | { op: EditOp.Move; from: number; to: number }
  | { op: EditOp.Resize; at: number; columns: number }
  | { op: EditOp.Remove; at: number }
  | { op: EditOp.Add; card: Card; at?: number }
  | { op: EditOp.Rename; title: string }
  | { op: EditOp.Icon; icon: string };

export type Applied = { ok: true; removed?: Card } | { ok: false; problem: string };

const ID_CHARS = 6;

const stable = (spec: Spec): Spec => ({ ...spec, blocks: spec.blocks.map((card) => ((card as Card).kind === 'interactive' && !(card as Card).id ? { ...(card as Card), id: `c${randomUUID().replace(/-/g, '').slice(0, ID_CHARS)}` } : card)) });

const EDITS: { [K in EditOp]: (spec: Spec, edit: Extract<ViewEdit, { op: K }>) => Edited } = {
  [EditOp.Update]: (spec, { at, patch }) => updateCard(spec, at, patch),
  [EditOp.Move]: (spec, { from, to }) => moveCard(spec, from, to),
  [EditOp.Resize]: (spec, { at, columns }) => resizeCard(spec, at, columns),
  [EditOp.Remove]: (spec, { at }) => removeCard(spec, at),
  [EditOp.Add]: (spec, { card, at }) => addCard(spec, card, at),
  [EditOp.Rename]: (spec, { title }) => (title.trim() ? { ok: true, spec: { ...spec, title: title.trim() } } : { ok: false, problem: 'A view needs a name' }),
  [EditOp.Icon]: (spec, { icon }) => (tabIconOf(icon) ? { ok: true, spec: { ...spec, icon } } : { ok: false, problem: `${icon} is not an icon a view can have` })
};

export const editedSpec = (spec: unknown, edit: ViewEdit): Edited => (EDITS[edit.op] as (spec: Spec, edit: ViewEdit) => Edited)(stable(spec as Spec), edit);

export async function applyViewEdit(root: string, id: string, edit: ViewEdit): Promise<Applied> {
  const store = dashboardStore(root);
  const raw = await store.raw(id);
  if (!raw.ok) {
    return raw;
  }
  const edited = editedSpec(raw.spec, edit);
  if (!edited.ok) {
    return edited;
  }
  const saved = await store.save(id, edited.spec);

  return saved.ok ? { ok: true, ...(edited.removed && { removed: edited.removed }) } : saved;
}
