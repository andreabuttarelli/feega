import type { Item } from '@feega/live-edit/design-system';
import { isExcepted, type Drift, type Exception, type Occurrence } from '@feega/live-edit/unlinked-colours';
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

const placeOf = ({ file, line, col, literal, replacement }: Occurrence) => ({ file, line, col, literal, replacement });

export function driftOf(everything: Drift, exceptions: Exception[]): DriftView {
  const styles = everything.styles.map(({ token, value, occurrences }) => {
    const [kept, unlinked] = partition(occurrences, (o) => isExcepted(exceptions, o.file, o.context, o.literal));

    return { token, value, occurrences: unlinked.map(placeOf), excepted: kept.map(placeOf) };
  });

  return {
    excepted: styles.reduce((sum, style) => sum + style.excepted.length, 0),
    styles: styles.filter((style) => style.occurrences.length || style.excepted.length).sort((a, b) => b.occurrences.length - a.occurrences.length)
  };
}

function partition<T>(list: T[], test: (item: T) => boolean): [T[], T[]] {
  return [list.filter(test), list.filter((item) => !test(item))];
}
