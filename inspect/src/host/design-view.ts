import type { Item } from '@feega/live-edit/design-system';
import type { Drift } from '@feega/live-edit/unlinked-colours';
import type { DesignItem, DriftView } from '../messages';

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

export const driftOf = (drift: Drift): DriftView => ({
  excepted: drift.excepted,
  styles: drift.styles.map(({ token, value, occurrences }) => ({ token, value, occurrences: occurrences.map(({ file, line, col, literal, replacement }) => ({ file, line, col, literal, replacement })) }))
});
