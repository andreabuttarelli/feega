import type { ComponentRow } from '../host/component-list';
import { keyOfComponent } from './components';

type Ports = { shoot: (row: ComponentRow) => Promise<string | null>; save: (row: ComponentRow, png: string) => void; paused: () => boolean };

export function componentPreviews({ shoot, save, paused }: Ports) {
  let pngs = $state<Record<string, string>>({});
  let failures = $state<string[]>([]);
  const asked = new Set<string>();
  const queue: ComponentRow[] = [];
  let running = false;

  const byFile = new Map<string, string>();

  async function pump() {
    if (running) {
      return;
    }
    running = true;
    while (queue.length && !paused()) {
      const row = queue.shift()!;
      const png = await shoot(row);
      if (png) {
        pngs[keyOfComponent(row)] = png;
        save(row, png);
        continue;
      }
      failures = [...failures, keyOfComponent(row)];
    }
    running = false;
  }

  return {
    pngOf: (row: ComponentRow): string | null => pngs[keyOfComponent(row)] ?? null,
    failed: (row: ComponentRow) => failures.includes(keyOfComponent(row)),
    seed: (cached: { file: string; png: string }[]) => {
      for (const { file, png } of cached) {
        byFile.set(file, png);
        const waiting = queue.filter((row) => row.file === file);
        waiting.forEach((row) => (queue.splice(queue.indexOf(row), 1), (pngs[keyOfComponent(row)] = png)));
      }
    },
    want: (row: ComponentRow) => {
      const key = keyOfComponent(row);
      if (asked.has(key)) {
        return;
      }
      asked.add(key);
      const cached = byFile.get(row.file);
      if (cached) {
        pngs[key] = cached;
        return;
      }
      queue.push(row);
      void pump();
    },
    resume: () => void pump()
  };
}

export type ComponentPreviews = Pick<ReturnType<typeof componentPreviews>, 'pngOf' | 'failed' | 'want'>;

export const NO_PREVIEWS: ComponentPreviews = { pngOf: () => null, failed: () => true, want: () => undefined };
