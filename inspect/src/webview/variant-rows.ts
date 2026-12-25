import type { VariantsView } from '../host/page-variants';
import { RowKind, type MenuRow } from './menu-rows';
import { BASE_LABEL, activeRow, nextName } from './page-variant-menu';

const BASE = 'base';
const NEW = 'new';

type Acts = {
  use: (id: string | null) => void;
  add: (name: string) => void;
  share: (id: string, shared: boolean) => void;
  apply: (id: string) => void;
  save: () => void;
  discard: (id: string, shared: boolean) => void;
};

export function variantRows(view: VariantsView | null, acts: Acts): MenuRow[] {
  if (!view?.supported) {
    return [];
  }
  const active = activeRow(view);
  const options = [{ value: BASE, label: BASE_LABEL.toLowerCase() }, ...view.rows.map((row) => ({ value: row.id, label: row.name })), { value: NEW, label: 'new variant' }];
  const pick = (value: string) => (value === NEW ? acts.add(nextName(view.rows)) : acts.use(value === BASE ? null : value));
  const list: MenuRow = { kind: RowKind.Many, id: 'variant', label: 'variant', value: active?.id ?? BASE, options, set: pick };
  if (!active) {
    return [list];
  }

  return [
    list,
    { kind: RowKind.Toggle, id: 'variant-share', label: 'share variant with team', on: active.shared === true, set: (on) => acts.share(active.id, on) },
    { kind: RowKind.Action, id: 'variant-apply', label: 'apply variant to the files', run: () => acts.apply(active.id) },
    { kind: RowKind.Action, id: 'variant-save-page', label: 'save variant as new page', run: acts.save },
    { kind: RowKind.Action, id: 'variant-discard', label: 'discard variant', run: () => acts.discard(active.id, active.shared === true) }
  ];
}
