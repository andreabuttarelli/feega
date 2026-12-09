import type { MenuItem } from './structure-menu';
import { LOCK_HINT, type VariantRow } from './variants-section';

const PREFIX = 'variant:';
const SEPARATOR = '\u0000';

const titled = (prop: string) => prop.charAt(0).toUpperCase() + prop.slice(1);

export const variantItems = (rows: VariantRow[]): MenuItem[] =>
  rows.map((row) => ({
    id: `${PREFIX}${row.prop}`,
    label: titled(row.prop),
    disabled: row.lock ? LOCK_HINT[row.lock] : undefined,
    items: row.options.map((option) => ({ id: `${PREFIX}${row.prop}${SEPARATOR}${option}`, label: option === row.default ? `${option} (default)` : option, checked: option === row.current }))
  }));

export function variantPicked(id: string): { prop: string; option: string } | null {
  if (!id.startsWith(PREFIX)) {
    return null;
  }
  const [prop, option] = id.slice(PREFIX.length).split(SEPARATOR);
  return option === undefined ? null : { prop, option };
}
