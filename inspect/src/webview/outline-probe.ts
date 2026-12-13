import type { OutlineItem } from './content-outline';
import { shownOf } from './page-form';

const BATCH = 16;

export async function probeOutline<T>(items: OutlineItem[], ask: (item: OutlineItem) => Promise<T>, take: (item: OutlineItem, found: T) => void, live: () => boolean): Promise<void> {
  const shown = items.filter((item) => shownOf(item.seen));

  for (let from = 0; from < shown.length; from += BATCH) {
    if (!live()) {
      return;
    }
    await Promise.all(shown.slice(from, from + BATCH).map(async (item) => take(item, await ask(item))));
  }
}
