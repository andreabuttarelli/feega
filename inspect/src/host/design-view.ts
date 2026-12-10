import type { Item } from '@feega/live-edit/design-system';
import type { DesignItem } from '../messages';

export const MAX_VIEW_USES = 50;

export const viewOf = (items: Item[]): DesignItem[] =>
  items.map((item) => ({
    id: item.id,
    kind: item.kind,
    value: item.value,
    parts: item.parts,
    token: item.token?.name,
    modes: item.token && Object.fromEntries(Object.entries(item.token.modes).map(([mode, { raw }]) => [mode, raw])),
    count: item.uses.length,
    uses: item.uses.slice(0, MAX_VIEW_USES).map(({ file, line, col, text, part }) => ({ file, line, col, text, part }))
  }));
