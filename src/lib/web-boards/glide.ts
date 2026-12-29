type Clock = { now: () => number; frame: (run: () => void) => () => void };

type Path = { from: number[]; to: number[]; startMs: number };

export type Glide = { to: (key: string, target: number[]) => void; at: (key: string) => number[] | null; drop: (key: string) => void; stop: () => void };

export function openGlide(ms: number, { now, frame }: Clock, draw: (keys: string[]) => void): Glide {
  const paths = new Map<string, Path>();
  const moving = new Set<string>();
  let cancel: (() => void) | null = null;

  const doneOf = ({ startMs }: Path) => Math.min(1, (now() - startMs) / ms);

  function at(key: string): number[] | null {
    const path = paths.get(key);
    if (!path) {
      return null;
    }
    const done = doneOf(path);

    return path.to.map((end, i) => (done === 1 ? end : path.from[i] + (end - path.from[i]) * done));
  }

  function step() {
    const keys = [...moving];
    keys.filter((key) => doneOf(paths.get(key)!) === 1).forEach((key) => moving.delete(key));
    cancel = moving.size ? frame(step) : null;
    draw(keys);
  }

  return {
    at,
    to(key, target) {
      paths.set(key, { from: at(key) ?? target, to: target, startMs: now() });
      moving.add(key);
      cancel ??= frame(step);
    },
    drop(key) {
      paths.delete(key);
      moving.delete(key);
    },
    stop() {
      cancel?.();
      moving.clear();
    }
  };
}
