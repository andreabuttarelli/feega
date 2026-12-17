import type { ComponentRow } from '../host/component-list';
import { keyOfComponent } from './components';
import type { Variant } from './prop-controls';

export type Shot = { png: string | null; variants: Variant[] };

export type Saved = { png: string; variants: Variant[] } | { png: string; variant: Variant };

export type Cached = { file: string; png: string; variants: Variant[]; shots: Record<string, string> };

type Ports = { shoot: (row: ComponentRow, variant: Variant | null) => Promise<Shot>; save: (row: ComponentRow, entry: Saved) => void; paused: () => boolean };

type Job = { row: ComponentRow; variant: Variant | null };

const variantKeyOf = (row: ComponentRow, variant: Variant) => `${keyOfComponent(row)}#${variant.label}`;

export function componentPreviews({ shoot, save, paused }: Ports) {
  let pngs = $state<Record<string, string>>({});
  let variants = $state<Record<string, Variant[]>>({});
  let failures = $state<string[]>([]);
  const asked = new Set<string>();
  const queue: Job[] = [];
  const cachedByFile = new Map<string, Cached>();
  let running = false;

  async function runOne({ row, variant }: Job) {
    const { png, variants: found } = await shoot(row, variant);
    if (!png) {
      failures = [...failures, variant ? variantKeyOf(row, variant) : keyOfComponent(row)];
      return;
    }
    if (variant) {
      pngs[variantKeyOf(row, variant)] = png;
      save(row, { png, variant });
      return;
    }
    pngs[keyOfComponent(row)] = png;
    variants[keyOfComponent(row)] = found;
    save(row, { png, variants: found });
  }

  async function pump() {
    if (running) {
      return;
    }
    running = true;
    while (queue.length && !paused()) {
      await runOne(queue.shift()!);
    }
    running = false;
  }

  function show(row: ComponentRow, cached: Cached) {
    pngs[keyOfComponent(row)] = cached.png;
    variants[keyOfComponent(row)] = cached.variants;
    for (const [label, png] of Object.entries(cached.shots)) {
      pngs[`${keyOfComponent(row)}#${label}`] = png;
    }
  }

  return {
    pngOf: (row: ComponentRow): string | null => pngs[keyOfComponent(row)] ?? null,
    failed: (row: ComponentRow) => failures.includes(keyOfComponent(row)),
    variantsOf: (row: ComponentRow): Variant[] => variants[keyOfComponent(row)] ?? [],
    variantPng: (row: ComponentRow, variant: Variant): string | null => pngs[variantKeyOf(row, variant)] ?? null,
    variantFailed: (row: ComponentRow, variant: Variant) => failures.includes(variantKeyOf(row, variant)),
    seed: (cached: Cached[]) => {
      for (const entry of cached) {
        cachedByFile.set(entry.file, entry);
        const waiting = queue.filter((job) => job.row.file === entry.file && !job.variant);
        waiting.forEach((job) => (queue.splice(queue.indexOf(job), 1), show(job.row, entry)));
      }
    },
    want: (row: ComponentRow) => {
      const key = keyOfComponent(row);
      if (asked.has(key)) {
        return;
      }
      asked.add(key);
      const cached = cachedByFile.get(row.file);
      if (cached) {
        show(row, cached);
        return;
      }
      queue.push({ row, variant: null });
      void pump();
    },
    wantVariant: (row: ComponentRow, variant: Variant) => {
      const key = variantKeyOf(row, variant);
      if (asked.has(key) || pngs[key]) {
        return;
      }
      asked.add(key);
      const cached = cachedByFile.get(row.file)?.shots[variant.label];
      if (cached) {
        pngs[key] = cached;
        return;
      }
      queue.push({ row, variant });
      void pump();
    },
    resume: () => void pump()
  };
}

export type ComponentPreviews = Pick<ReturnType<typeof componentPreviews>, 'pngOf' | 'failed' | 'variantsOf' | 'variantPng' | 'variantFailed' | 'want' | 'wantVariant'>;

export const NO_PREVIEWS: ComponentPreviews = { pngOf: () => null, failed: () => true, variantsOf: () => [], variantPng: () => null, variantFailed: () => true, want: () => undefined, wantVariant: () => undefined };
