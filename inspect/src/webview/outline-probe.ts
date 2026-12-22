import { outlineKey, type OutlineItem } from './content-outline';
import { shownOf } from './page-form';

const BATCH = 16;

export type Answered<T> = [item: OutlineItem, found: T][];

type Deps<T> = { ask: (item: OutlineItem) => Promise<T>; take: (found: Answered<T>) => void };

export async function probeOutline<T>(items: OutlineItem[], ask: Deps<T>['ask'], take: Deps<T>['take'], live: () => boolean): Promise<void> {
  const shown = items.filter((item) => shownOf(item.seen));

  for (let from = 0; from < shown.length; from += BATCH) {
    if (!live()) {
      return;
    }
    take(await Promise.all(shown.slice(from, from + BATCH).map(async (item): Promise<Answered<T>[number]> => [item, await ask(item)])));
  }
}

export function outlineProbes<T>({ ask, take }: Deps<T>) {
  let known = new Set<string>();
  let project: unknown[] = [];

  return (items: OutlineItem[], now: unknown[]) => {
    if (now.some((each, i) => each !== project[i])) {
      known = new Set();
      project = now;
    }
    const mine = known;
    let live = true;

    const heard = (found: Answered<T>) => {
      if (mine !== known) {
        return;
      }
      found.forEach(([item]) => mine.add(outlineKey(item)));
      take(found);
    };
    void probeOutline(items.filter((item) => !mine.has(outlineKey(item))), ask, heard, () => live);

    return () => {
      live = false;
    };
  };
}
