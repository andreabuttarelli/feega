import type { Cell, Row } from './data-model';
import type { MdAction } from './markdown-files';
import { FnOp, OP_FN, type FnAction, type Writable } from './fn-spec';
import { BlockSourceKind, isRecord } from './spec-kit';

export type Edit = { op: FnOp; changes?: Record<string, Cell> };
export type Planned = { action: FnAction | MdAction; label: string };

const isScalar = (value: unknown) => value === null || ['string', 'number', 'boolean'].includes(typeof value);

function changesOf(writable: Writable, given: Edit['changes']): Record<string, Cell> {
  if (!isRecord(given) || !Object.values(given).every(isScalar)) {
    throw new Error('The change has to be single values');
  }
  const stray = Object.keys(given).find((column) => !writable.columns.includes(column));
  if (stray) {
    throw new Error(`"${stray}" is not editable in this table`);
  }

  return given;
}

function keyOf(writable: Writable, row: Row | undefined): Record<string, Cell> {
  const missing = writable.key.find((column) => row?.[column] === undefined || row[column] === null);
  if (!row || missing) {
    throw new Error(missing ? `The row has no value for the key "${missing}"` : 'That row is no longer there. Refresh the view');
  }

  return Object.fromEntries(writable.key.map((column) => [column, row[column]]));
}

const PLANS: Record<FnOp, (writable: Writable, edit: Edit, row: Row | undefined) => { args: unknown[]; label: string }> = {
  [FnOp.Update]: (writable, edit, row) => {
    const patch = changesOf(writable, edit.changes);
    const [column] = Object.keys(patch);
    if (!column) {
      throw new Error('Nothing to change');
    }

    return { args: [keyOf(writable, row), patch], label: Object.keys(patch).length === 1 ? `Edit ${column}` : 'Edit row' };
  },
  [FnOp.Create]: (writable, edit) => {
    const fields = changesOf(writable, edit.changes);
    if (!Object.keys(fields).length) {
      throw new Error('Fill in at least one column');
    }

    return { args: [fields], label: 'Add row' };
  },
  [FnOp.Remove]: (writable, _edit, row) => ({ args: [keyOf(writable, row)], label: 'Delete row' })
};

export function planEdit(writable: Writable | undefined, edit: Edit, row: Row | undefined): Planned {
  if (!writable || !writable.ops.includes(edit.op)) {
    throw new Error(`This table does not allow to ${edit.op} rows`);
  }
  const { args, label } = PLANS[edit.op](writable, edit, row);

  if (writable.glob) {
    return { action: { kind: BlockSourceKind.Markdown, op: edit.op, glob: writable.glob, args }, label };
  }

  return { action: { kind: BlockSourceKind.Fn, fn: OP_FN[edit.op], args }, label };
}
